import sqlite3 from 'sqlite3';
import { open, Database as SQLiteDatabase } from 'sqlite';
import path from 'path';

class Database {
  private static instance: Database;
  private db: SQLiteDatabase | null = null;

  private constructor() {}

  static getInstance(): Database {
    if (!Database.instance) {
      Database.instance = new Database();
    }
    return Database.instance;
  }

  async initialize() {
    if (this.db) return;

    try {
      const dbPath = path.join(process.cwd(), 'data', 'formfiller.db');
      
      this.db = await open({
        filename: dbPath,
        driver: sqlite3.Database
      });

      await this.createTables();
      console.log('✅ Database initialized');
    } catch (error) {
      console.error('❌ Database initialization failed:', error);
      throw error;
    }
  }

  async createTables() {
    if (!this.db) throw new Error('Database not initialized');

    // Settings table
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Jobs history table
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS jobs (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        status TEXT NOT NULL,
        url TEXT,
        location TEXT,
        result TEXT,
        error TEXT,
        started_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        completed_at DATETIME
      )
    `);

    // Form fill history
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS form_fills (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        url TEXT NOT NULL,
        success BOOLEAN,
        fields_filled INTEGER,
        error TEXT,
        filled_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Discovered shelters (using adoption_form columns for surrender forms)
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS shelters_cache (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        place_id TEXT UNIQUE,
        name TEXT NOT NULL,
        address TEXT,
        phone TEXT,
        website TEXT,
        google_maps_url TEXT,
        rating REAL,
        review_count INTEGER,
        has_adoption_form BOOLEAN,  -- Actually stores has_surrender_form
        adoption_form_url TEXT,      -- Actually stores surrender_form_url
        has_foster_form BOOLEAN,
        foster_form_url TEXT,
        location_lat REAL,
        location_lng REAL,
        discovered_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Activity log
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS activity_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL,
        message TEXT NOT NULL,
        data TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // API keys (encrypted in production)
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS api_keys (
        key TEXT PRIMARY KEY,
        value TEXT,
        description TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Cache table for form schemas and field mappings
    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS cache (
        key TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        data TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        last_accessed DATETIME DEFAULT CURRENT_TIMESTAMP,
        hit_count INTEGER DEFAULT 0
      )
    `);
  }

  // Settings operations
  async getSetting(key: string): Promise<string | undefined> {
    if (!this.db) await this.initialize();
    const result = await this.db!.get('SELECT value FROM settings WHERE key = ?', key);
    return result?.value;
  }

  async setSetting(key: string, value: string): Promise<void> {
    if (!this.db) await this.initialize();
    await this.db!.run(
      'INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)',
      key, value
    );
  }

  async getAllSettings() {
    if (!this.db) await this.initialize();
    return await this.db!.all('SELECT * FROM settings');
  }

  // Job operations
  async createJob(id: string, type: string, data: any = {}) {
    if (!this.db) await this.initialize();
    await this.db!.run(
      'INSERT INTO jobs (id, type, status, url, location) VALUES (?, ?, ?, ?, ?)',
      id, type, 'running', data.url || null, data.location || null
    );
  }

  async updateJob(id: string, status: string, result: any = null, error: string | null = null) {
    if (!this.db) await this.initialize();
    await this.db!.run(
      'UPDATE jobs SET status = ?, result = ?, error = ?, completed_at = CURRENT_TIMESTAMP WHERE id = ?',
      status, result ? JSON.stringify(result) : null, error, id
    );
  }

  async getJob(id: string) {
    if (!this.db) await this.initialize();
    const job = await this.db!.get('SELECT * FROM jobs WHERE id = ?', id);
    if (job && job.result) {
      job.result = JSON.parse(job.result);
    }
    return job;
  }

  async getRecentJobs(limit: number = 10) {
    if (!this.db) await this.initialize();
    const jobs = await this.db!.all(
      'SELECT * FROM jobs ORDER BY started_at DESC LIMIT ?',
      limit
    );
    return jobs.map(job => {
      if (job.result) {
        job.result = JSON.parse(job.result);
      }
      return job;
    });
  }

  // Form fill history
  async logFormFill(url: string, success: boolean, fieldsFilled: number, error: string | null = null) {
    if (!this.db) await this.initialize();
    await this.db!.run(
      'INSERT INTO form_fills (url, success, fields_filled, error) VALUES (?, ?, ?, ?)',
      url, success, fieldsFilled, error
    );
  }

  async getFormFillStats() {
    if (!this.db) await this.initialize();
    const stats = await this.db!.get(`
      SELECT 
        COUNT(*) as total,
        SUM(success) as successful,
        SUM(fields_filled) as total_fields
      FROM form_fills
    `);
    return stats;
  }

  // Shelter operations
  async saveShelter(shelter: any) {
    if (!this.db) await this.initialize();
    await this.db!.run(
      `INSERT OR REPLACE INTO shelters_cache (
        place_id, name, address, phone, website, google_maps_url,
        rating, review_count, has_adoption_form, adoption_form_url,
        has_foster_form, foster_form_url, location_lat, location_lng
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      shelter.placeId, shelter.name, shelter.address, shelter.phone,
      shelter.website, shelter.googleMapsUrl, shelter.rating,
      shelter.reviewCount, shelter.hasAdoptionForm, shelter.adoptionFormUrl,
      shelter.hasFosterForm, shelter.fosterFormUrl,
      shelter.location?.lat, shelter.location?.lng
    );
  }

  async getShelters(limit: number = 100) {
    if (!this.db) await this.initialize();
    return await this.db!.all(
      'SELECT * FROM shelters_cache ORDER BY discovered_at DESC LIMIT ?',
      limit
    );
  }

  async getShelterCount() {
    if (!this.db) await this.initialize();
    const result = await this.db!.get('SELECT COUNT(*) as count FROM shelters_cache');
    return result.count;
  }

  async getAllShelters() {
    if (!this.db) await this.initialize();
    return await this.db!.all(
      'SELECT * FROM shelters_cache ORDER BY discovered_at DESC'
    );
  }

  // Activity log
  async logActivity(type: string, message: string, data: any = null) {
    if (!this.db) await this.initialize();
    await this.db!.run(
      'INSERT INTO activity_log (type, message, data) VALUES (?, ?, ?)',
      type, message, data ? JSON.stringify(data) : null
    );
  }

  async getActivityLog(limit: number = 20) {
    if (!this.db) await this.initialize();
    const logs = await this.db!.all(
      'SELECT * FROM activity_log ORDER BY created_at DESC LIMIT ?',
      limit
    );
    return logs.map(log => {
      if (log.data) {
        log.data = JSON.parse(log.data);
      }
      return log;
    });
  }

  // API key management
  async saveApiKey(key: string, value: string, description: string = '') {
    if (!this.db) await this.initialize();
    await this.db!.run(
      'INSERT OR REPLACE INTO api_keys (key, value, description) VALUES (?, ?, ?)',
      key, value, description
    );
  }

  async getApiKey(key: string) {
    if (!this.db) await this.initialize();
    const result = await this.db!.get('SELECT value FROM api_keys WHERE key = ?', key);
    return result?.value;
  }

  // Statistics
  async getStatistics() {
    if (!this.db) await this.initialize();
    const formStats = await this.getFormFillStats();
    const shelterCount = await this.getShelterCount();
    const recentJobs = await this.db!.get(
      'SELECT COUNT(*) as count FROM jobs WHERE started_at > datetime("now", "-24 hours")'
    );
    
    return {
      forms: formStats,
      shelters: shelterCount,
      recentJobs: recentJobs.count,
      cache: { totalEntries: 0 } // Will be updated from cache service
    };
  }

  // Settings operations
  async getSettings() {
    if (!this.db) await this.initialize();
    const settings = await this.db!.all('SELECT key, value FROM settings');
    const result: Record<string, string> = {};
    for (const setting of settings) {
      result[setting.key] = setting.value;
    }
    return result;
  }

  async saveSetting(key: string, value: string) {
    if (!this.db) await this.initialize();
    await this.db!.run(
      'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)',
      key, value
    );
  }

  // Cache operations
  async getCacheEntries() {
    if (!this.db) await this.initialize();
    return await this.db!.all(
      'SELECT * FROM cache ORDER BY last_accessed DESC'
    );
  }

  async clearCacheEntry(key: string) {
    if (!this.db) await this.initialize();
    const result = await this.db!.run(
      'DELETE FROM cache WHERE key = ?',
      key
    );
    return result.changes > 0;
  }

  async clearAllCache() {
    if (!this.db) await this.initialize();
    const result = await this.db!.run('DELETE FROM cache');
    return result.changes;
  }

  async close() {
    if (this.db) {
      await this.db.close();
      this.db = null;
    }
  }
}

export default Database.getInstance();