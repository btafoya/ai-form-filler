import sqlite3 from 'sqlite3';
import { open } from 'sqlite';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

class Database {
  constructor() {
    this.db = null;
  }

  async initialize() {
    try {
      this.db = await open({
        filename: path.join(__dirname, '../data/formfiller.db'),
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

    // Discovered shelters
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
        has_adoption_form BOOLEAN,
        adoption_form_url TEXT,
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
  }

  // Settings operations
  async getSetting(key) {
    const result = await this.db.get('SELECT value FROM settings WHERE key = ?', key);
    return result?.value;
  }

  async setSetting(key, value) {
    await this.db.run(
      'INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)',
      key, value
    );
  }

  async getAllSettings() {
    return await this.db.all('SELECT * FROM settings');
  }

  // Job operations
  async createJob(id, type, data = {}) {
    await this.db.run(
      'INSERT INTO jobs (id, type, status, url, location) VALUES (?, ?, ?, ?, ?)',
      id, type, 'running', data.url || null, data.location || null
    );
  }

  async updateJob(id, status, result = null, error = null) {
    await this.db.run(
      'UPDATE jobs SET status = ?, result = ?, error = ?, completed_at = CURRENT_TIMESTAMP WHERE id = ?',
      status, result ? JSON.stringify(result) : null, error, id
    );
  }

  async getJob(id) {
    const job = await this.db.get('SELECT * FROM jobs WHERE id = ?', id);
    if (job && job.result) {
      job.result = JSON.parse(job.result);
    }
    return job;
  }

  async getRecentJobs(limit = 10) {
    const jobs = await this.db.all(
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
  async logFormFill(url, success, fieldsFilled, error = null) {
    await this.db.run(
      'INSERT INTO form_fills (url, success, fields_filled, error) VALUES (?, ?, ?, ?)',
      url, success, fieldsFilled, error
    );
  }

  async getFormFillStats() {
    const stats = await this.db.get(`
      SELECT 
        COUNT(*) as total,
        SUM(success) as successful,
        SUM(fields_filled) as total_fields
      FROM form_fills
    `);
    return stats;
  }

  async getFormFillHistory(limit = 50) {
    return await this.db.all(
      'SELECT * FROM form_fills ORDER BY filled_at DESC LIMIT ?',
      limit
    );
  }

  // Shelter operations
  async saveShelter(shelter) {
    await this.db.run(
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

  async getShelters(limit = 100) {
    return await this.db.all(
      'SELECT * FROM shelters_cache ORDER BY discovered_at DESC LIMIT ?',
      limit
    );
  }

  async getShelterCount() {
    const result = await this.db.get('SELECT COUNT(*) as count FROM shelters_cache');
    return result.count;
  }

  // Activity log
  async logActivity(type, message, data = null) {
    await this.db.run(
      'INSERT INTO activity_log (type, message, data) VALUES (?, ?, ?)',
      type, message, data ? JSON.stringify(data) : null
    );
  }

  async getActivityLog(limit = 20) {
    const logs = await this.db.all(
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
  async saveApiKey(key, value, description = '') {
    await this.db.run(
      'INSERT OR REPLACE INTO api_keys (key, value, description) VALUES (?, ?, ?)',
      key, value, description
    );
  }

  async getApiKey(key) {
    const result = await this.db.get('SELECT value FROM api_keys WHERE key = ?', key);
    return result?.value;
  }

  async getAllApiKeys() {
    return await this.db.all('SELECT key, description, created_at FROM api_keys');
  }

  // Statistics
  async getStatistics() {
    const formStats = await this.getFormFillStats();
    const shelterCount = await this.getShelterCount();
    const recentJobs = await this.db.get(
      'SELECT COUNT(*) as count FROM jobs WHERE started_at > datetime("now", "-24 hours")'
    );
    
    return {
      forms: formStats,
      shelters: shelterCount,
      recentJobs: recentJobs.count
    };
  }

  // Cleanup old data
  async cleanup(daysToKeep = 30) {
    const cutoffDate = `datetime('now', '-${daysToKeep} days')`;
    
    await this.db.run(`DELETE FROM jobs WHERE completed_at < ${cutoffDate}`);
    await this.db.run(`DELETE FROM activity_log WHERE created_at < ${cutoffDate}`);
    await this.db.run(`DELETE FROM form_fills WHERE filled_at < ${cutoffDate}`);
  }

  async close() {
    if (this.db) {
      await this.db.close();
    }
  }
}

export default new Database();