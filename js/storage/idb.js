// ============================================================
// ADAPTER INDEXEDDB (chỉ chạy trong trình duyệt)
// Lưu kho tri thức bền vững giữa các phiên - NHƯNG chỉ trong trình
// duyệt của người dùng: xóa dữ liệu trình duyệt / đổi thiết bị là mất
// (có cảnh báo rõ trong giao diện + chức năng Xuất sao lưu).
// ============================================================

const DB_NAME = 'triviet-ai';
const DB_VERSION = 1;
const STORE_NAME = 'knowledge';

export class IndexedDBAdapter {
  constructor() { this.db = null; }

  async init() {
    if (typeof indexedDB === 'undefined') {
      throw new Error('Trình duyệt không hỗ trợ IndexedDB.');
    }
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const os = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          os.createIndex('type', 'type');
          os.createIndex('topic', 'topic');
          os.createIndex('createdAt', 'createdAt');
        }
      };
      req.onsuccess = () => { this.db = req.result; resolve(true); };
      req.onerror = () => reject(new Error('Không mở được IndexedDB: ' + (req.error?.message || 'lỗi không rõ')));
    });
  }

  _tx(mode) {
    return this.db.transaction(STORE_NAME, mode).objectStore(STORE_NAME);
  }

  async getAll() {
    return new Promise((resolve, reject) => {
      const req = this._tx('readonly').getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async put(entry) { return this.putMany([entry]); }

  async putMany(entries) {
    if (!entries.length) return 0;
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(STORE_NAME, 'readwrite');
      const os = tx.objectStore(STORE_NAME);
      for (const e of entries) os.put(e);
      tx.oncomplete = () => resolve(entries.length);
      tx.onerror = () => reject(tx.error);
    });
  }

  async delete(id) { return this.deleteMany([id]); }

  async deleteMany(ids) {
    if (!ids.length) return 0;
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction(STORE_NAME, 'readwrite');
      const os = tx.objectStore(STORE_NAME);
      for (const id of ids) os.delete(id);
      tx.oncomplete = () => resolve(ids.length);
      tx.onerror = () => reject(tx.error);
    });
  }

  async clear() {
    return new Promise((resolve, reject) => {
      const req = this._tx('readwrite').clear();
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
  }

  async count() {
    return new Promise((resolve, reject) => {
      const req = this._tx('readonly').count();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async close() {
    if (this.db) { this.db.close(); this.db = null; }
  }
}
