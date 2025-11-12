import express from 'express';
import { join, resolve } from 'path';
import { existsSync } from 'fs';
import DatabaseManager from './database.js';
import FileOrganizer from './fileOrganizer.js';

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));

// تهيئة قاعدة البيانات
const db = new DatabaseManager();
let organizer = null;

console.log('🚀 File Organizer System Starting...');

// تهيئة غير متزامنة
(async () => {
  await db.initialize();
  organizer = new FileOrganizer(db);
  console.log('✓ System initialized and ready');
})();

/**
 * الصفحة الرئيسية
 */
app.get('/', (req, res) => {
  res.sendFile(join(process.cwd(), 'public', 'index.html'));
});

/**
 * API: الحصول على جميع المشاريع
 */
app.get('/api/projects', (req, res) => {
  try {
    const projects = db.getAllProjects();
    res.json({
      success: true,
      data: projects
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * API: الحصول على تفاصيل مشروع
 */
app.get('/api/projects/:id', (req, res) => {
  try {
    const projectId = parseInt(req.params.id);
    const project = db.getProject(projectId);

    if (!project) {
      return res.status(404).json({
        success: false,
        error: 'Project not found'
      });
    }

    const files = db.getProjectFiles(projectId);
    const folders = db.getProjectFolders(projectId);
    const stats = db.getProjectStats(projectId);
    const logs = db.getProjectLogs(projectId);

    res.json({
      success: true,
      data: {
        project,
        files,
        folders,
        stats,
        logs
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * API: البحث في الملفات
 */
app.get('/api/projects/:id/search', (req, res) => {
  try {
    const projectId = parseInt(req.params.id);
    const searchTerm = req.query.q || '';

    if (!searchTerm) {
      return res.status(400).json({
        success: false,
        error: 'Search term required'
      });
    }

    const results = db.searchFiles(projectId, searchTerm);

    res.json({
      success: true,
      data: results
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * API: بدء عملية الترتيب
 */
app.post('/api/organize', async (req, res) => {
  try {
    const { path, name } = req.body;

    if (!path) {
      return res.status(400).json({
        success: false,
        error: 'Path is required'
      });
    }

    // التحقق من وجود المسار
    const absolutePath = resolve(path);
    if (!existsSync(absolutePath)) {
      return res.status(404).json({
        success: false,
        error: `Path does not exist: ${absolutePath}`
      });
    }

    // بدء عملية الترتيب في الخلفية
    res.json({
      success: true,
      message: 'Organization started',
      path: absolutePath
    });

    // تشغيل عملية الترتيب
    try {
      const result = await organizer.organize(absolutePath, name);
      console.log('✓ Organization completed:', result);
    } catch (orgError) {
      console.error('✗ Organization failed:', orgError);
    }
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * API: إنشاء نسخة منظمة
 */
app.post('/api/projects/:id/create-copy', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id);
    const { outputPath } = req.body;

    if (!outputPath) {
      return res.status(400).json({
        success: false,
        error: 'Output path is required'
      });
    }

    const result = await organizer.createOrganizedCopy(projectId, outputPath);

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * API: حذف مشروع
 */
app.delete('/api/projects/:id', (req, res) => {
  try {
    const projectId = parseInt(req.params.id);
    db.deleteProject(projectId);

    res.json({
      success: true,
      message: 'Project deleted successfully'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * API: الحصول على إحصائيات عامة
 */
app.get('/api/stats', (req, res) => {
  try {
    const projects = db.getAllProjects();

    let totalFiles = 0;
    let totalFolders = 0;

    projects.forEach(project => {
      totalFiles += project.total_files || 0;
      totalFolders += project.total_folders || 0;
    });

    res.json({
      success: true,
      data: {
        totalProjects: projects.length,
        totalFiles,
        totalFolders,
        recentProjects: projects.slice(0, 5)
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * API: التحقق من صحة المسار
 */
app.post('/api/validate-path', (req, res) => {
  try {
    const { path } = req.body;

    if (!path) {
      return res.status(400).json({
        success: false,
        error: 'Path is required'
      });
    }

    const absolutePath = resolve(path);
    const exists = existsSync(absolutePath);

    res.json({
      success: true,
      data: {
        path: absolutePath,
        exists,
        isValid: exists
      }
    });
  } catch (error) {
    res.json({
      success: false,
      data: {
        path: req.body.path,
        exists: false,
        isValid: false,
        error: error.message
      }
    });
  }
});

/**
 * API: حالة النظام
 */
app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    database: 'connected'
  });
});

/**
 * Error Handler
 */
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({
    success: false,
    error: 'Internal server error',
    message: err.message
  });
});

/**
 * 404 Handler
 */
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'Endpoint not found'
  });
});

/**
 * بدء السيرفر
 */
app.listen(PORT, () => {
  console.log(`
╔════════════════════════════════════════════════════════════╗
║                                                            ║
║        📁 File Organizer System                           ║
║        نظام ترتيب وتنظيم الملفات الذكي                   ║
║                                                            ║
║        Server running on: http://localhost:${PORT}         ║
║        Database: SQLite (Auto-created)                     ║
║        Status: Ready ✓                                     ║
║                                                            ║
╚════════════════════════════════════════════════════════════╝
  `);
  console.log('Available endpoints:');
  console.log('  GET  /                          - Main interface');
  console.log('  GET  /api/projects              - List all projects');
  console.log('  GET  /api/projects/:id          - Get project details');
  console.log('  POST /api/organize              - Start organizing');
  console.log('  GET  /api/stats                 - System statistics');
  console.log('  POST /api/validate-path         - Validate path');
  console.log('  GET  /api/health                - Health check');
  console.log('');
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n\n🛑 Shutting down gracefully...');
  db.close();
  process.exit(0);
});

export default app;
