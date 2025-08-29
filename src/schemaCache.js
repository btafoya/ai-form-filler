import { promises as fs } from 'fs';
import path from 'path';

export class SchemaCache {
  constructor(cacheFilePath) {
    this.cacheFilePath = cacheFilePath;
    this.cache = new Map();
    this.dirty = false;
  }

  async load() {
    try {
      const data = await fs.readFile(this.cacheFilePath, 'utf-8');
      const parsed = JSON.parse(data);
      this.cache = new Map(Object.entries(parsed));
    } catch (error) {
      // Cache file doesn't exist or is invalid, start fresh
      this.cache = new Map();
    }
  }

  async save() {
    if (!this.dirty) return;

    try {
      const dir = path.dirname(this.cacheFilePath);
      await fs.mkdir(dir, { recursive: true });
      
      const data = Object.fromEntries(this.cache);
      await fs.writeFile(this.cacheFilePath, JSON.stringify(data, null, 2));
      this.dirty = false;
    } catch (error) {
      console.error('Error saving cache:', error);
    }
  }

  async get(url) {
    if (this.cache.size === 0) {
      await this.load();
    }

    const key = this.normalizeUrl(url);
    const entry = this.cache.get(key);
    
    if (entry) {
      // Check if cache entry is still fresh (24 hours)
      const age = Date.now() - entry.timestamp;
      if (age < 24 * 60 * 60 * 1000) {
        return entry.mappings;
      } else {
        // Cache expired, remove it
        this.cache.delete(key);
        this.dirty = true;
      }
    }

    return null;
  }

  async set(url, mappings) {
    if (this.cache.size === 0) {
      await this.load();
    }

    const key = this.normalizeUrl(url);
    this.cache.set(key, {
      mappings,
      timestamp: Date.now(),
      url: url
    });
    this.dirty = true;
    
    // Auto-save after setting
    await this.save();
  }

  async delete(url) {
    const key = this.normalizeUrl(url);
    if (this.cache.delete(key)) {
      this.dirty = true;
      await this.save();
    }
  }

  async clear() {
    this.cache.clear();
    this.dirty = true;
    await this.save();
  }

  normalizeUrl(url) {
    // Remove query parameters and fragments for consistent caching
    try {
      const parsed = new URL(url);
      return `${parsed.protocol}//${parsed.host}${parsed.pathname}`;
    } catch {
      return url;
    }
  }

  async getStats() {
    if (this.cache.size === 0) {
      await this.load();
    }

    const stats = {
      totalEntries: this.cache.size,
      sites: new Set(),
      oldestEntry: null,
      newestEntry: null
    };

    for (const [key, entry] of this.cache) {
      const url = new URL(entry.url || key);
      stats.sites.add(url.host);

      if (!stats.oldestEntry || entry.timestamp < stats.oldestEntry.timestamp) {
        stats.oldestEntry = { url: key, timestamp: entry.timestamp };
      }
      if (!stats.newestEntry || entry.timestamp > stats.newestEntry.timestamp) {
        stats.newestEntry = { url: key, timestamp: entry.timestamp };
      }
    }

    stats.sites = Array.from(stats.sites);
    return stats;
  }
}