import initSqlJs from 'sql.js';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { dirname } from 'path';

/**
 * Database Manager - نظام قاعدة البيانات الذكي
 * يقوم بإنشاء قاعدة البيانات تلقائياً وإضافة الحقول حسب الحاجة
 */
class DatabaseManager {
  constructor(dbPath = './data/organizer.db') {
    this.dbPath = dbPath;
    this.db = null;
    this.SQL = null;
  }

  /**
   * تهيئة قاعدة البيانات وإنشاء الجداول
   */
  async initialize() {
    try {
      // إنشاء مجلد البيانات إذا لم يكن موجوداً
      const dir = dirname(this.dbPath);
      if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true });
      }

      // تهيئة SQL.js
      this.SQL = await initSqlJs();

      // فتح أو إنشاء قاعدة البيانات
      if (existsSync(this.dbPath)) {
        const buffer = readFileSync(this.dbPath);
        this.db = new this.SQL.Database(buffer);
      } else {
        this.db = new this.SQL.Database();
      }

      // إنشاء جدول المشاريع
      this.db.run(`
        CREATE TABLE IF NOT EXISTS projects (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          path TEXT UNIQUE NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          total_files INTEGER DEFAULT 0,
          total_folders INTEGER DEFAULT 0,
          status TEXT DEFAULT 'pending'
        )
      `);

      // إنشاء جدول الملفات
      this.db.run(`
        CREATE TABLE IF NOT EXISTS files (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          project_id INTEGER NOT NULL,
          name TEXT NOT NULL,
          original_path TEXT NOT NULL,
          organized_path TEXT,
          extension TEXT,
          size INTEGER,
          type TEXT,
          description TEXT,
          code_analysis TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
        )
      `);

      // إنشاء جدول المجلدات
      this.db.run(`
        CREATE TABLE IF NOT EXISTS folders (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          project_id INTEGER NOT NULL,
          name TEXT NOT NULL,
          original_path TEXT NOT NULL,
          organized_path TEXT,
          parent_id INTEGER,
          depth INTEGER DEFAULT 0,
          file_count INTEGER DEFAULT 0,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
          FOREIGN KEY (parent_id) REFERENCES folders(id) ON DELETE CASCADE
        )
      `);

      // إنشاء جدول سجل العمليات
      this.db.run(`
        CREATE TABLE IF NOT EXISTS operation_logs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          project_id INTEGER,
          operation_type TEXT NOT NULL,
          description TEXT,
          status TEXT DEFAULT 'success',
          error_message TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
        )
      `);

      // إنشاء فهارس لتحسين الأداء
      this.db.run(`CREATE INDEX IF NOT EXISTS idx_files_project ON files(project_id)`);
      this.db.run(`CREATE INDEX IF NOT EXISTS idx_files_extension ON files(extension)`);
      this.db.run(`CREATE INDEX IF NOT EXISTS idx_folders_project ON folders(project_id)`);
      this.db.run(`CREATE INDEX IF NOT EXISTS idx_logs_project ON operation_logs(project_id)`);

      // حفظ قاعدة البيانات
      this.save();

      console.log('✓ Database initialized successfully');
    } catch (error) {
      console.error('✗ Database initialization error:', error);
      throw error;
    }
  }

  /**
   * حفظ قاعدة البيانات
   */
  save() {
    if (this.db) {
      const data = this.db.export();
      const buffer = Buffer.from(data);
      writeFileSync(this.dbPath, buffer);
    }
  }

  /**
   * إضافة مشروع جديد
   */
  addProject(name, path) {
    try {
      this.db.run('INSERT INTO projects (name, path) VALUES (?, ?)', [name, path]);
      const result = this.db.exec('SELECT last_insert_rowid() as id');
      this.save();
      return result[0].values[0][0];
    } catch (error) {
      // المشروع موجود مسبقاً، إرجاع ID الموجود
      const result = this.db.exec('SELECT id FROM projects WHERE path = ?', [path]);
      if (result.length > 0 && result[0].values.length > 0) {
        return result[0].values[0][0];
      }
      throw error;
    }
  }

  /**
   * إضافة ملف
   */
  addFile(fileData) {
    this.db.run(`
      INSERT INTO files (
        project_id, name, original_path, organized_path,
        extension, size, type, description, code_analysis
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      fileData.project_id,
      fileData.name,
      fileData.original_path,
      fileData.organized_path || null,
      fileData.extension,
      fileData.size,
      fileData.type,
      fileData.description || null,
      fileData.code_analysis || null
    ]);
    this.save();
  }

  /**
   * إضافة مجلد
   */
  addFolder(folderData) {
    this.db.run(`
      INSERT INTO folders (
        project_id, name, original_path, organized_path,
        parent_id, depth, file_count
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `, [
      folderData.project_id,
      folderData.name,
      folderData.original_path,
      folderData.organized_path || null,
      folderData.parent_id || null,
      folderData.depth || 0,
      folderData.file_count || 0
    ]);
    const result = this.db.exec('SELECT last_insert_rowid() as id');
    this.save();
    return { lastInsertRowid: result[0].values[0][0] };
  }

  /**
   * تحديث معلومات المشروع
   */
  updateProject(projectId, updates) {
    this.db.run(`
      UPDATE projects
      SET total_files = ?, total_folders = ?, status = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [updates.total_files, updates.total_folders, updates.status, projectId]);
    this.save();
  }

  /**
   * إضافة سجل عملية
   */
  addLog(projectId, operationType, description, status = 'success', errorMessage = null) {
    this.db.run(`
      INSERT INTO operation_logs (project_id, operation_type, description, status, error_message)
      VALUES (?, ?, ?, ?, ?)
    `, [projectId, operationType, description, status, errorMessage]);
    this.save();
  }

  /**
   * الحصول على جميع المشاريع
   */
  getAllProjects() {
    const result = this.db.exec('SELECT * FROM projects ORDER BY updated_at DESC');
    return this.resultToArray(result);
  }

  /**
   * الحصول على مشروع حسب ID
   */
  getProject(projectId) {
    const result = this.db.exec('SELECT * FROM projects WHERE id = ?', [projectId]);
    const arr = this.resultToArray(result);
    return arr.length > 0 ? arr[0] : null;
  }

  /**
   * الحصول على ملفات المشروع
   */
  getProjectFiles(projectId) {
    const result = this.db.exec('SELECT * FROM files WHERE project_id = ? ORDER BY name', [projectId]);
    return this.resultToArray(result);
  }

  /**
   * الحصول على مجلدات المشروع
   */
  getProjectFolders(projectId) {
    const result = this.db.exec('SELECT * FROM folders WHERE project_id = ? ORDER BY depth, name', [projectId]);
    return this.resultToArray(result);
  }

  /**
   * الحصول على سجلات العمليات
   */
  getProjectLogs(projectId) {
    const result = this.db.exec('SELECT * FROM operation_logs WHERE project_id = ? ORDER BY created_at DESC LIMIT 100', [projectId]);
    return this.resultToArray(result);
  }

  /**
   * البحث في الملفات
   */
  searchFiles(projectId, searchTerm) {
    const result = this.db.exec(`
      SELECT * FROM files
      WHERE project_id = ? AND (
        name LIKE ? OR
        description LIKE ? OR
        code_analysis LIKE ?
      )
      ORDER BY name
    `, [projectId, `%${searchTerm}%`, `%${searchTerm}%`, `%${searchTerm}%`]);
    return this.resultToArray(result);
  }

  /**
   * إحصائيات المشروع
   */
  getProjectStats(projectId) {
    const filesByType = this.resultToArray(
      this.db.exec(`
        SELECT type, COUNT(*) as count, SUM(size) as total_size
        FROM files
        WHERE project_id = ?
        GROUP BY type
      `, [projectId])
    );

    const filesByExtension = this.resultToArray(
      this.db.exec(`
        SELECT extension, COUNT(*) as count
        FROM files
        WHERE project_id = ?
        GROUP BY extension
        ORDER BY count DESC
        LIMIT 10
      `, [projectId])
    );

    return {
      filesByType,
      filesByExtension
    };
  }

  /**
   * حذف مشروع
   */
  deleteProject(projectId) {
    this.db.run('DELETE FROM projects WHERE id = ?', [projectId]);
    this.save();
  }

  /**
   * تحويل نتيجة SQL.js إلى مصفوفة من الكائنات
   */
  resultToArray(result) {
    if (!result || result.length === 0) return [];

    const columns = result[0].columns;
    const values = result[0].values;

    return values.map(row => {
      const obj = {};
      columns.forEach((col, index) => {
        obj[col] = row[index];
      });
      return obj;
    });
  }

  /**
   * تنفيذ استعلام وإرجاع prepare-like object
   */
  prepare(sql) {
    return {
      run: (...params) => {
        this.db.run(sql, params);
        this.save();
      }
    };
  }

  /**
   * إغلاق قاعدة البيانات
   */
  close() {
    if (this.db) {
      this.save();
      this.db.close();
    }
  }
}

export default DatabaseManager;
