import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import session from 'express-session';
import path from 'path';
import { fileURLToPath } from 'url';
import multer from 'multer';
import fs from 'fs/promises';
import dotenv from 'dotenv';

// Import services
import { FormFiller } from './formFiller.js';
import { GoogleSheetsDataSource } from './dataSources/googleSheets.js';
import { SchemaCache } from './schemaCache.js';
import { PlacesSearch } from './services/placesSearch.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = createServer(app);
const io = new Server(server, {
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true
  }
});

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));
app.use(session({
  secret: process.env.SESSION_SECRET || 'dev-secret-key-change-in-production',
  resave: false,
  saveUninitialized: true,
  cookie: { secure: process.env.NODE_ENV === 'production' }
}));

// File upload configuration
const upload = multer({ 
  dest: 'uploads/',
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
});

// Global state
const activeJobs = new Map();
let googleSheetsDataSource = null;
let schemaCache = null;
let placesSearch = null;

// Initialize services
async function initializeServices() {
  try {
    const sheetId = process.env.GOOGLE_SHEET_ID;
    const credentialsPath = process.env.GOOGLE_CREDENTIALS_PATH || './credentials/google-sheets-credentials.json';
    
    if (sheetId) {
      googleSheetsDataSource = new GoogleSheetsDataSource({
        spreadsheetId: sheetId,
        credentialsPath
      });
    }
    
    schemaCache = new SchemaCache('./cache/schemas.json');
    
    const placesApiKey = process.env.GOOGLE_PLACES_API_KEY;
    if (placesApiKey) {
      placesSearch = new PlacesSearch(placesApiKey);
    }
    
    console.log('✅ Services initialized');
  } catch (error) {
    console.error('❌ Failed to initialize services:', error);
  }
}

// API Routes

// System status
app.get('/api/status', (req, res) => {
  res.json({
    status: 'operational',
    services: {
      googleSheets: googleSheetsDataSource ? 'connected' : 'disconnected',
      placesApi: placesSearch ? 'configured' : 'not configured',
      cache: schemaCache ? 'ready' : 'not initialized'
    },
    activeJobs: activeJobs.size,
    timestamp: new Date().toISOString()
  });
});

// Configuration endpoints
app.get('/api/config', (req, res) => {
  res.json({
    hasGoogleSheetId: !!process.env.GOOGLE_SHEET_ID,
    hasPlacesApiKey: !!process.env.GOOGLE_PLACES_API_KEY,
    hasCredentials: !!process.env.GOOGLE_CREDENTIALS_PATH,
    headless: process.env.HEADLESS !== 'false'
  });
});

app.post('/api/config', async (req, res) => {
  try {
    const { googleSheetId, placesApiKey, credentialsPath } = req.body;
    
    // Update environment variables (in memory only)
    if (googleSheetId) process.env.GOOGLE_SHEET_ID = googleSheetId;
    if (placesApiKey) process.env.GOOGLE_PLACES_API_KEY = placesApiKey;
    if (credentialsPath) process.env.GOOGLE_CREDENTIALS_PATH = credentialsPath;
    
    // Reinitialize services
    await initializeServices();
    
    res.json({ success: true, message: 'Configuration updated' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Upload credentials file
app.post('/api/upload-credentials', upload.single('credentials'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }
    
    const credentialsDir = './credentials';
    await fs.mkdir(credentialsDir, { recursive: true });
    
    const targetPath = path.join(credentialsDir, 'google-sheets-credentials.json');
    await fs.rename(req.file.path, targetPath);
    
    process.env.GOOGLE_CREDENTIALS_PATH = targetPath;
    await initializeServices();
    
    res.json({ success: true, message: 'Credentials uploaded successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Google Sheets operations
app.post('/api/sheets/create-structure', async (req, res) => {
  try {
    if (!googleSheetsDataSource) {
      return res.status(400).json({ error: 'Google Sheets not configured' });
    }
    
    const success = await googleSheetsDataSource.createSpreadsheetStructure();
    res.json({ success });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/sheets/urls', async (req, res) => {
  try {
    if (!googleSheetsDataSource) {
      return res.status(400).json({ error: 'Google Sheets not configured' });
    }
    
    const urls = await googleSheetsDataSource.getUrlList();
    res.json(urls);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/sheets/shelters', async (req, res) => {
  try {
    if (!googleSheetsDataSource) {
      return res.status(400).json({ error: 'Google Sheets not configured' });
    }
    
    const shelters = await googleSheetsDataSource.getShelters();
    res.json(shelters);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/sheets/user-data/:row', async (req, res) => {
  try {
    if (!googleSheetsDataSource) {
      return res.status(400).json({ error: 'Google Sheets not configured' });
    }
    
    const rowNumber = parseInt(req.params.row) || 2;
    const userData = await googleSheetsDataSource.getUserData('UserData', rowNumber);
    res.json(userData);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Shelter search
app.post('/api/search-shelters', async (req, res) => {
  try {
    if (!placesSearch) {
      return res.status(400).json({ error: 'Google Places API not configured' });
    }
    
    const { location, radius = 50000, discoverForms = false } = req.body;
    const jobId = Date.now().toString();
    
    activeJobs.set(jobId, { 
      type: 'shelter-search', 
      status: 'running',
      location,
      startTime: new Date()
    });
    
    // Send job ID immediately
    res.json({ jobId });
    
    // Run search asynchronously
    (async () => {
      try {
        io.emit('job-update', { jobId, status: 'searching', message: 'Searching for shelters...' });
        
        let shelters = await placesSearch.searchNearby(location, radius);
        
        io.emit('job-update', { 
          jobId, 
          status: 'found', 
          message: `Found ${shelters.length} shelters`,
          data: { count: shelters.length }
        });
        
        if (discoverForms && shelters.length > 0) {
          io.emit('job-update', { jobId, status: 'discovering', message: 'Discovering forms...' });
          shelters = await placesSearch.findAdoptionForms(shelters);
        }
        
        // Save to Google Sheets
        if (googleSheetsDataSource && shelters.length > 0) {
          io.emit('job-update', { jobId, status: 'saving', message: 'Saving to Google Sheets...' });
          const formatted = placesSearch.formatForSpreadsheet(shelters);
          await googleSheetsDataSource.saveShelters(formatted);
        }
        
        activeJobs.set(jobId, { 
          ...activeJobs.get(jobId),
          status: 'completed',
          results: shelters,
          endTime: new Date()
        });
        
        io.emit('job-complete', { jobId, results: shelters });
        
      } catch (error) {
        activeJobs.set(jobId, { 
          ...activeJobs.get(jobId),
          status: 'failed',
          error: error.message
        });
        
        io.emit('job-error', { jobId, error: error.message });
      }
    })();
    
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Form filling
app.post('/api/fill-form', async (req, res) => {
  try {
    if (!googleSheetsDataSource) {
      return res.status(400).json({ error: 'Google Sheets not configured' });
    }
    
    const { url, rowNumber = 2, headless = true } = req.body;
    const jobId = Date.now().toString();
    
    activeJobs.set(jobId, { 
      type: 'form-fill', 
      status: 'running',
      url,
      startTime: new Date()
    });
    
    res.json({ jobId });
    
    // Run form filling asynchronously
    (async () => {
      try {
        io.emit('job-update', { jobId, status: 'starting', message: 'Initializing form filler...' });
        
        const formFiller = new FormFiller({
          dataSource: googleSheetsDataSource,
          schemaCache,
          headless
        });
        
        io.emit('job-update', { jobId, status: 'filling', message: 'Filling form...' });
        
        const result = await formFiller.fillForm(url);
        
        activeJobs.set(jobId, { 
          ...activeJobs.get(jobId),
          status: 'completed',
          result,
          endTime: new Date()
        });
        
        io.emit('job-complete', { jobId, result });
        
      } catch (error) {
        activeJobs.set(jobId, { 
          ...activeJobs.get(jobId),
          status: 'failed',
          error: error.message
        });
        
        io.emit('job-error', { jobId, error: error.message });
      }
    })();
    
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Batch processing
app.post('/api/batch-process', async (req, res) => {
  try {
    if (!googleSheetsDataSource) {
      return res.status(400).json({ error: 'Google Sheets not configured' });
    }
    
    const { headless = true } = req.body;
    const jobId = Date.now().toString();
    
    activeJobs.set(jobId, { 
      type: 'batch-process', 
      status: 'running',
      startTime: new Date()
    });
    
    res.json({ jobId });
    
    // Run batch processing asynchronously
    (async () => {
      try {
        io.emit('job-update', { jobId, status: 'loading', message: 'Loading URLs from sheet...' });
        
        const urls = await googleSheetsDataSource.getUrlList();
        const pendingUrls = urls.filter(u => u.status !== 'completed');
        
        io.emit('job-update', { 
          jobId, 
          status: 'processing', 
          message: `Processing ${pendingUrls.length} URLs...`,
          data: { total: pendingUrls.length, current: 0 }
        });
        
        const formFiller = new FormFiller({
          dataSource: googleSheetsDataSource,
          schemaCache,
          headless
        });
        
        const results = [];
        
        for (let i = 0; i < pendingUrls.length; i++) {
          const urlInfo = pendingUrls[i];
          
          io.emit('job-update', { 
            jobId, 
            status: 'processing', 
            message: `Processing ${urlInfo.url}...`,
            data: { total: pendingUrls.length, current: i + 1 }
          });
          
          try {
            await googleSheetsDataSource.updateUrlStatus(urlInfo.url, 'processing');
            const result = await formFiller.fillForm(urlInfo.url);
            results.push({ url: urlInfo.url, ...result });
            
            if (result.success) {
              // Status updated in formFiller Phase 6
            } else {
              await googleSheetsDataSource.updateUrlStatus(urlInfo.url, 'failed', result.error);
            }
          } catch (error) {
            await googleSheetsDataSource.updateUrlStatus(urlInfo.url, 'error', error.message);
            results.push({ url: urlInfo.url, success: false, error: error.message });
          }
          
          // Delay between forms
          if (i < pendingUrls.length - 1) {
            await new Promise(resolve => setTimeout(resolve, 2000));
          }
        }
        
        activeJobs.set(jobId, { 
          ...activeJobs.get(jobId),
          status: 'completed',
          results,
          endTime: new Date()
        });
        
        io.emit('job-complete', { jobId, results });
        
      } catch (error) {
        activeJobs.set(jobId, { 
          ...activeJobs.get(jobId),
          status: 'failed',
          error: error.message
        });
        
        io.emit('job-error', { jobId, error: error.message });
      }
    })();
    
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Job status
app.get('/api/jobs/:jobId', (req, res) => {
  const job = activeJobs.get(req.params.jobId);
  if (!job) {
    return res.status(404).json({ error: 'Job not found' });
  }
  res.json(job);
});

app.get('/api/jobs', (req, res) => {
  const jobs = Array.from(activeJobs.entries()).map(([id, job]) => ({
    id,
    ...job
  }));
  res.json(jobs);
});

// Cache management
app.get('/api/cache/stats', async (req, res) => {
  try {
    const stats = await schemaCache.getStats();
    res.json(stats);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/cache/clear', async (req, res) => {
  try {
    await schemaCache.clear();
    res.json({ success: true, message: 'Cache cleared' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Serve the main app
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// WebSocket connection
io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);
  
  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

// Start server
const PORT = process.env.PORT || 3000;

initializeServices().then(() => {
  server.listen(PORT, () => {
    console.log(`
╔═══════════════════════════════════════════════════╗
║     AI Form Filler - Web Interface               ║
╠═══════════════════════════════════════════════════╣
║                                                   ║
║     🌐 Server running at:                        ║
║     http://localhost:${PORT}                     ║
║                                                   ║
║     📊 Admin Interface:                          ║
║     http://localhost:${PORT}/                    ║
║                                                   ║
╚═══════════════════════════════════════════════════╝
    `);
  });
});

export default app;