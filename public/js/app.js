// AI Form Filler - Admin Dashboard Application
class FormFillerApp {
  constructor() {
    this.socket = null;
    this.currentPage = 'dashboard';
    this.activeJobs = new Map();
    this.init();
  }

  async init() {
    this.setupWebSocket();
    this.setupNavigation();
    this.setupEventHandlers();
    await this.loadInitialData();
    this.showPage('dashboard');
  }

  setupWebSocket() {
    this.socket = io();
    
    this.socket.on('connect', () => {
      console.log('Connected to server');
      this.updateStatus('online');
    });

    this.socket.on('disconnect', () => {
      console.log('Disconnected from server');
      this.updateStatus('offline');
    });

    this.socket.on('job-update', (data) => {
      this.handleJobUpdate(data);
    });

    this.socket.on('job-complete', (data) => {
      this.handleJobComplete(data);
    });

    this.socket.on('job-error', (data) => {
      this.handleJobError(data);
    });
  }

  setupNavigation() {
    document.querySelectorAll('.nav-link').forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const page = link.dataset.page;
        this.showPage(page);
      });
    });
  }

  setupEventHandlers() {
    // Search Shelters Form
    const searchForm = document.getElementById('search-shelters-form');
    if (searchForm) {
      searchForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.searchShelters();
      });
    }

    // Fill Form Form
    const fillFormForm = document.getElementById('fill-form-form');
    if (fillFormForm) {
      fillFormForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.fillSingleForm();
      });
    }

    // Batch Process Button
    const batchBtn = document.getElementById('start-batch');
    if (batchBtn) {
      batchBtn.addEventListener('click', () => this.startBatchProcess());
    }

    // Create Sheets Button
    const createSheetsBtn = document.getElementById('create-sheets-btn');
    if (createSheetsBtn) {
      createSheetsBtn.addEventListener('click', () => this.createSheetStructure());
    }

    // Refresh Stats Button
    const refreshStatsBtn = document.getElementById('refresh-stats');
    if (refreshStatsBtn) {
      refreshStatsBtn.addEventListener('click', () => this.loadSheetStats());
    }

    // Cache Management
    const refreshCacheBtn = document.getElementById('refresh-cache-stats');
    if (refreshCacheBtn) {
      refreshCacheBtn.addEventListener('click', () => this.loadCacheStats());
    }

    const clearCacheBtn = document.getElementById('clear-cache');
    if (clearCacheBtn) {
      clearCacheBtn.addEventListener('click', () => this.clearCache());
    }

    // Settings Form
    const settingsForm = document.getElementById('settings-form');
    if (settingsForm) {
      settingsForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.saveSettings();
      });
    }

    // Credentials Upload
    const uploadBtn = document.getElementById('upload-credentials-btn');
    const fileInput = document.getElementById('credentials-file');
    
    if (uploadBtn && fileInput) {
      uploadBtn.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', (e) => this.uploadCredentials(e));
    }
  }

  showPage(page) {
    // Hide all pages
    document.querySelectorAll('.page').forEach(p => p.classList.add('hidden'));
    
    // Show selected page
    const pageElement = document.getElementById(`${page}-page`);
    if (pageElement) {
      pageElement.classList.remove('hidden');
    }

    // Update nav active state
    document.querySelectorAll('.nav-link').forEach(link => {
      if (link.dataset.page === page) {
        link.classList.add('bg-gray-800', 'text-white');
        link.classList.remove('text-gray-300');
      } else {
        link.classList.remove('bg-gray-800', 'text-white');
        link.classList.add('text-gray-300');
      }
    });

    this.currentPage = page;

    // Load page-specific data
    if (page === 'batch-process') {
      this.loadPendingUrls();
    } else if (page === 'sheets') {
      this.loadSheetStats();
    } else if (page === 'cache') {
      this.loadCacheStats();
    } else if (page === 'dashboard') {
      this.loadDashboardData();
    } else if (page === 'settings') {
      this.loadSettings();
    }
  }

  async loadInitialData() {
    try {
      const response = await fetch('/api/status');
      const status = await response.json();
      this.updateDashboard(status);
    } catch (error) {
      console.error('Failed to load initial data:', error);
    }
  }

  async loadDashboardData() {
    try {
      // Load system status
      const statusRes = await fetch('/api/status');
      const status = await statusRes.json();
      
      document.getElementById('active-jobs-count').textContent = status.activeJobs || 0;

      // Load statistics from database
      const statsRes = await fetch('/api/statistics');
      if (statsRes.ok) {
        const stats = await statsRes.json();
        document.getElementById('forms-filled-count').textContent = stats.forms?.successful || 0;
        document.getElementById('shelters-count').textContent = stats.shelters || 0;
      }

      // Load cache stats
      const cacheRes = await fetch('/api/cache/stats');
      if (cacheRes.ok) {
        const cacheStats = await cacheRes.json();
        document.getElementById('cache-size').textContent = cacheStats.totalEntries || 0;
      }

      // Load activity log
      const activityRes = await fetch('/api/activity');
      if (activityRes.ok) {
        const activities = await activityRes.json();
        this.updateActivityLog(activities);
      }

    } catch (error) {
      console.error('Failed to load dashboard data:', error);
    }
  }

  updateActivityLog(activities) {
    const logContainer = document.getElementById('activity-log');
    if (!logContainer) return;

    if (activities.length === 0) {
      logContainer.innerHTML = '<p class="text-gray-500 text-sm">No recent activity</p>';
      return;
    }

    logContainer.innerHTML = activities.map(activity => `
      <div class="flex items-start gap-3 p-3 bg-gray-50 rounded-lg">
        <i class="ri-${this.getActivityIcon(activity.type)} text-lg ${this.getActivityColor(activity.type)}"></i>
        <div class="flex-1">
          <p class="text-sm font-medium text-gray-900">${activity.message}</p>
          <p class="text-xs text-gray-500">${new Date(activity.created_at).toLocaleString()}</p>
        </div>
      </div>
    `).join('');
  }

  getActivityIcon(type) {
    const icons = {
      'search': 'search-line',
      'fill': 'file-edit-line',
      'batch': 'stack-line',
      'error': 'error-warning-line',
      'success': 'checkbox-circle-line'
    };
    return icons[type] || 'information-line';
  }

  getActivityColor(type) {
    const colors = {
      'error': 'text-red-500',
      'success': 'text-green-500',
      'search': 'text-blue-500',
      'fill': 'text-purple-500',
      'batch': 'text-orange-500'
    };
    return colors[type] || 'text-gray-500';
  }

  async searchShelters() {
    const location = document.getElementById('search-location').value;
    const radius = parseInt(document.getElementById('search-radius').value) * 1000;
    const discoverForms = document.getElementById('discover-forms').checked;

    try {
      const response = await fetch('/api/search-shelters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ location, radius, discoverForms })
      });

      const data = await response.json();
      
      if (data.jobId) {
        this.activeJobs.set(data.jobId, { type: 'shelter-search' });
        this.showNotification('Search started', 'info');
        
        // Show results section
        document.getElementById('search-results').classList.remove('hidden');
        document.getElementById('shelters-list').innerHTML = `
          <div class="flex items-center gap-2 text-blue-600">
            <div class="animate-spin">
              <i class="ri-loader-4-line"></i>
            </div>
            <span>Searching for shelters...</span>
          </div>
        `;
      }
    } catch (error) {
      this.showNotification('Failed to start search', 'error');
    }
  }

  async fillSingleForm() {
    const url = document.getElementById('form-url').value;
    const rowNumber = parseInt(document.getElementById('user-row').value);
    const headless = document.getElementById('headless-mode').checked;

    try {
      const response = await fetch('/api/fill-form', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, rowNumber, headless })
      });

      const data = await response.json();
      
      if (data.jobId) {
        this.activeJobs.set(data.jobId, { type: 'form-fill' });
        
        // Show progress
        const progressDiv = document.getElementById('fill-progress');
        progressDiv.classList.remove('hidden');
        document.getElementById('fill-status').textContent = 'Starting form fill process...';
      }
    } catch (error) {
      this.showNotification('Failed to start form filling', 'error');
    }
  }

  async startBatchProcess() {
    try {
      const response = await fetch('/api/batch-process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ headless: true })
      });

      const data = await response.json();
      
      if (data.jobId) {
        this.activeJobs.set(data.jobId, { type: 'batch-process' });
        
        // Show progress section
        document.getElementById('batch-progress').classList.remove('hidden');
        document.getElementById('batch-log').innerHTML = '<p class="text-sm text-gray-600">Starting batch processing...</p>';
      }
    } catch (error) {
      this.showNotification('Failed to start batch processing', 'error');
    }
  }

  async loadPendingUrls() {
    try {
      const response = await fetch('/api/sheets/urls');
      const urls = await response.json();
      
      const pendingUrls = urls.filter(u => u.status !== 'completed');
      const listElement = document.getElementById('pending-urls-list');
      
      if (pendingUrls.length === 0) {
        listElement.innerHTML = '<p class="text-gray-500 text-sm">No pending URLs found</p>';
      } else {
        listElement.innerHTML = pendingUrls.map(url => `
          <div class="flex items-center justify-between py-2 border-b border-gray-100 last:border-0">
            <span class="text-sm text-gray-700">${url.url}</span>
            <span class="px-2 py-1 text-xs rounded-full ${this.getStatusBadgeClass(url.status)}">
              ${url.status}
            </span>
          </div>
        `).join('');
      }
    } catch (error) {
      console.error('Failed to load pending URLs:', error);
    }
  }

  getStatusBadgeClass(status) {
    const classes = {
      'pending': 'bg-yellow-100 text-yellow-800',
      'processing': 'bg-blue-100 text-blue-800',
      'completed': 'bg-green-100 text-green-800',
      'failed': 'bg-red-100 text-red-800',
      'error': 'bg-red-100 text-red-800'
    };
    return classes[status] || 'bg-gray-100 text-gray-800';
  }

  async createSheetStructure() {
    try {
      const response = await fetch('/api/sheets/create-structure', {
        method: 'POST'
      });

      const data = await response.json();
      
      if (data.success) {
        this.showNotification('Sheet structure created successfully', 'success');
      } else {
        this.showNotification('Failed to create sheet structure', 'error');
      }
    } catch (error) {
      this.showNotification('Error creating sheet structure', 'error');
    }
  }

  async loadSheetStats() {
    try {
      const response = await fetch('/api/sheets/urls');
      const urls = await response.json();
      
      const stats = {
        total: urls.length,
        pending: urls.filter(u => u.status === 'pending').length,
        completed: urls.filter(u => u.status === 'completed').length,
        failed: urls.filter(u => u.status === 'failed' || u.status === 'error').length
      };

      document.getElementById('total-urls').textContent = stats.total;
      document.getElementById('pending-urls').textContent = stats.pending;
      document.getElementById('completed-urls').textContent = stats.completed;
      document.getElementById('failed-urls').textContent = stats.failed;
    } catch (error) {
      console.error('Failed to load sheet stats:', error);
    }
  }

  async loadCacheStats() {
    try {
      const response = await fetch('/api/cache/stats');
      const stats = await response.json();
      
      document.getElementById('cache-entries').textContent = stats.totalEntries || 0;
      document.getElementById('cached-sites').textContent = stats.sites?.length || 0;
      
      if (stats.newestEntry) {
        const date = new Date(stats.newestEntry.timestamp);
        document.getElementById('cache-updated').textContent = date.toLocaleString();
      }
    } catch (error) {
      console.error('Failed to load cache stats:', error);
    }
  }

  async clearCache() {
    if (!confirm('Are you sure you want to clear the cache?')) return;

    try {
      const response = await fetch('/api/cache/clear', {
        method: 'POST'
      });

      const data = await response.json();
      
      if (data.success) {
        this.showNotification('Cache cleared successfully', 'success');
        this.loadCacheStats();
      }
    } catch (error) {
      this.showNotification('Failed to clear cache', 'error');
    }
  }

  async loadSettings() {
    try {
      const response = await fetch('/api/config');
      const config = await response.json();
      
      // Update UI to show what's configured
      const statusText = [];
      if (config.hasGoogleSheetId) statusText.push('✓ Sheet ID');
      if (config.hasPlacesApiKey) statusText.push('✓ Places API');
      if (config.hasCredentials) statusText.push('✓ Credentials');
      
      document.getElementById('credentials-status').textContent = statusText.join(' | ');
    } catch (error) {
      console.error('Failed to load settings:', error);
    }
  }

  async saveSettings() {
    const googleSheetId = document.getElementById('google-sheet-id').value;
    const placesApiKey = document.getElementById('places-api-key').value;

    try {
      const response = await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ googleSheetId, placesApiKey })
      });

      const data = await response.json();
      
      if (data.success) {
        this.showNotification('Settings saved successfully', 'success');
        this.loadSettings();
      }
    } catch (error) {
      this.showNotification('Failed to save settings', 'error');
    }
  }

  async uploadCredentials(event) {
    const file = event.target.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('credentials', file);

    try {
      const response = await fetch('/api/upload-credentials', {
        method: 'POST',
        body: formData
      });

      const data = await response.json();
      
      if (data.success) {
        this.showNotification('Credentials uploaded successfully', 'success');
        this.loadSettings();
      }
    } catch (error) {
      this.showNotification('Failed to upload credentials', 'error');
    }
  }

  handleJobUpdate(data) {
    console.log('Job update:', data);
    
    const job = this.activeJobs.get(data.jobId);
    if (!job) return;

    if (job.type === 'batch-process') {
      this.updateBatchProgress(data);
    } else if (job.type === 'form-fill') {
      document.getElementById('fill-status').textContent = data.message;
    }

    // Add to activity log
    this.addActivity(data.message, job.type);
  }

  handleJobComplete(data) {
    console.log('Job complete:', data);
    
    const job = this.activeJobs.get(data.jobId);
    if (!job) return;

    this.activeJobs.delete(data.jobId);

    if (job.type === 'shelter-search' && data.results) {
      this.displayShelterResults(data.results);
    } else if (job.type === 'form-fill' && data.result) {
      this.displayFormFillResult(data.result);
    } else if (job.type === 'batch-process' && data.results) {
      this.displayBatchResults(data.results);
    }

    this.showNotification('Job completed successfully', 'success');
  }

  handleJobError(data) {
    console.log('Job error:', data);
    
    const job = this.activeJobs.get(data.jobId);
    if (job) {
      this.activeJobs.delete(data.jobId);
    }

    this.showNotification(`Error: ${data.error}`, 'error');
  }

  displayShelterResults(shelters) {
    const listElement = document.getElementById('shelters-list');
    
    if (shelters.length === 0) {
      listElement.innerHTML = '<p class="text-gray-500">No shelters found</p>';
      return;
    }

    listElement.innerHTML = shelters.map(shelter => `
      <div class="border border-gray-200 rounded-lg p-4">
        <h4 class="font-semibold text-gray-900">${shelter.name}</h4>
        <p class="text-sm text-gray-600 mt-1">${shelter.address}</p>
        
        <div class="mt-3 space-y-1">
          ${shelter.phone ? `<p class="text-sm"><i class="ri-phone-line text-gray-400"></i> ${shelter.phone}</p>` : ''}
          ${shelter.website ? `<p class="text-sm"><a href="${shelter.website}" target="_blank" class="text-blue-600 hover:underline"><i class="ri-global-line"></i> Website</a></p>` : ''}
          ${shelter.rating ? `<p class="text-sm"><i class="ri-star-line text-yellow-500"></i> ${shelter.rating} (${shelter.userRatingsTotal} reviews)</p>` : ''}
        </div>
        
        ${shelter.hasAdoptionForm || shelter.hasFosterForm ? `
          <div class="mt-3 pt-3 border-t border-gray-100">
            ${shelter.hasAdoptionForm ? `<span class="inline-block px-2 py-1 text-xs bg-green-100 text-green-800 rounded-full mr-2">Adoption Form</span>` : ''}
            ${shelter.hasFosterForm ? `<span class="inline-block px-2 py-1 text-xs bg-blue-100 text-blue-800 rounded-full">Foster Form</span>` : ''}
          </div>
        ` : ''}
      </div>
    `).join('');
  }

  displayFormFillResult(result) {
    const progressDiv = document.getElementById('fill-progress');
    
    if (result.success) {
      progressDiv.innerHTML = `
        <div class="bg-green-50 border border-green-200 rounded-lg p-4">
          <div class="flex items-center gap-3">
            <i class="ri-checkbox-circle-line text-green-600 text-xl"></i>
            <div>
              <p class="text-green-900 font-medium">Form filled successfully!</p>
              <p class="text-green-700 text-sm mt-1">Fields filled: ${result.fieldsFilled}</p>
            </div>
          </div>
        </div>
      `;
    } else {
      progressDiv.innerHTML = `
        <div class="bg-red-50 border border-red-200 rounded-lg p-4">
          <div class="flex items-center gap-3">
            <i class="ri-error-warning-line text-red-600 text-xl"></i>
            <div>
              <p class="text-red-900 font-medium">Form filling failed</p>
              <p class="text-red-700 text-sm mt-1">${result.error}</p>
            </div>
          </div>
        </div>
      `;
    }
  }

  updateBatchProgress(data) {
    if (data.data && data.data.total) {
      const progress = (data.data.current / data.data.total) * 100;
      document.getElementById('batch-progress-bar').style.width = `${progress}%`;
      document.getElementById('batch-progress-text').textContent = `${data.data.current}/${data.data.total}`;
    }

    const logElement = document.getElementById('batch-log');
    const entry = document.createElement('p');
    entry.className = 'text-sm text-gray-600';
    entry.textContent = `[${new Date().toLocaleTimeString()}] ${data.message}`;
    logElement.appendChild(entry);
    logElement.scrollTop = logElement.scrollHeight;
  }

  displayBatchResults(results) {
    const successful = results.filter(r => r.success).length;
    const failed = results.filter(r => !r.success).length;

    const logElement = document.getElementById('batch-log');
    logElement.innerHTML += `
      <div class="mt-4 p-4 bg-gray-100 rounded">
        <p class="font-semibold">Batch Processing Complete</p>
        <p class="text-sm mt-1">✅ Successful: ${successful}</p>
        <p class="text-sm">❌ Failed: ${failed}</p>
        <p class="text-sm">📝 Total: ${results.length}</p>
      </div>
    `;
  }

  addActivity(message, type) {
    const logContainer = document.getElementById('activity-log');
    if (!logContainer || this.currentPage !== 'dashboard') return;

    const entry = document.createElement('div');
    entry.className = 'flex items-start gap-3 p-3 bg-gray-50 rounded-lg';
    entry.innerHTML = `
      <i class="ri-${this.getActivityIcon(type)} text-lg ${this.getActivityColor(type)}"></i>
      <div class="flex-1">
        <p class="text-sm font-medium text-gray-900">${message}</p>
        <p class="text-xs text-gray-500">${new Date().toLocaleString()}</p>
      </div>
    `;

    logContainer.insertBefore(entry, logContainer.firstChild);

    // Keep only last 10 entries
    while (logContainer.children.length > 10) {
      logContainer.removeChild(logContainer.lastChild);
    }
  }

  updateStatus(status) {
    const indicator = document.getElementById('status-indicator');
    if (status === 'online') {
      indicator.innerHTML = `
        <div class="w-2 h-2 bg-green-400 rounded-full animate-pulse"></div>
        <span class="text-sm text-gray-400">System Online</span>
      `;
    } else {
      indicator.innerHTML = `
        <div class="w-2 h-2 bg-red-400 rounded-full"></div>
        <span class="text-sm text-gray-400">System Offline</span>
      `;
    }
  }

  updateDashboard(status) {
    document.getElementById('active-jobs-count').textContent = status.activeJobs || 0;
  }

  showNotification(message, type = 'info') {
    // Simple notification (can be enhanced with a toast library)
    console.log(`[${type.toUpperCase()}] ${message}`);
    
    // Add to activity log
    this.addActivity(message, type);
  }
}

// Initialize app when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  new FormFillerApp();
});