import { readdirSync, statSync, existsSync, mkdirSync, copyFileSync } from 'fs';
import { join, basename, extname, dirname, relative } from 'path';
import CodeAnalyzer from './codeAnalyzer.js';
import DatabaseManager from './database.js';

/**
 * File Organizer - نظام ترتيب الملفات الذكي
 * يقوم بترتيب الملفات مع الحفاظ على البنية الأصلية
 */
class FileOrganizer {
  constructor(dbManager) {
    this.db = dbManager;
    this.analyzer = new CodeAnalyzer();
    this.stats = {
      totalFiles: 0,
      totalFolders: 0,
      processedFiles: 0,
      errors: []
    };
  }

  /**
   * بدء عملية الترتيب
   */
  async organize(sourcePath, projectName = null) {
    try {
      // التحقق من وجود المسار
      if (!existsSync(sourcePath)) {
        throw new Error(`Path does not exist: ${sourcePath}`);
      }

      // إنشاء مشروع جديد
      const name = projectName || basename(sourcePath);
      const projectId = this.db.addProject(name, sourcePath);

      this.db.addLog(projectId, 'start', `Started organizing: ${sourcePath}`);

      // إعادة تعيين الإحصائيات
      this.stats = {
        totalFiles: 0,
        totalFolders: 0,
        processedFiles: 0,
        errors: [],
        filesByType: {},
        startTime: Date.now()
      };

      // مسح المسار
      console.log(`📂 Scanning: ${sourcePath}`);
      await this.scanDirectory(sourcePath, projectId, null, 0);

      // تحديث معلومات المشروع
      this.db.updateProject(projectId, {
        total_files: this.stats.totalFiles,
        total_folders: this.stats.totalFolders,
        status: 'completed'
      });

      const duration = ((Date.now() - this.stats.startTime) / 1000).toFixed(2);
      this.db.addLog(
        projectId,
        'complete',
        `Completed: ${this.stats.totalFiles} files, ${this.stats.totalFolders} folders in ${duration}s`
      );

      return {
        success: true,
        projectId,
        stats: this.stats,
        duration
      };
    } catch (error) {
      console.error('✗ Organization error:', error);
      if (projectId) {
        this.db.addLog(projectId, 'error', error.message, 'error', error.stack);
        this.db.updateProject(projectId, {
          total_files: this.stats.totalFiles,
          total_folders: this.stats.totalFolders,
          status: 'error'
        });
      }
      throw error;
    }
  }

  /**
   * مسح المجلد بشكل متكرر
   */
  async scanDirectory(dirPath, projectId, parentFolderId, depth) {
    try {
      const items = readdirSync(dirPath);

      // إضافة المجلد إلى قاعدة البيانات
      let folderId = null;
      if (depth > 0) {
        folderId = this.db.addFolder({
          project_id: projectId,
          name: basename(dirPath),
          original_path: dirPath,
          parent_id: parentFolderId,
          depth: depth
        }).lastInsertRowid;

        this.stats.totalFolders++;
      }

      const files = [];
      const folders = [];

      // تصنيف العناصر
      for (const item of items) {
        // تخطي المجلدات المخفية والخاصة
        if (this.shouldIgnore(item)) {
          continue;
        }

        const itemPath = join(dirPath, item);

        try {
          const stat = statSync(itemPath);

          if (stat.isDirectory()) {
            folders.push(itemPath);
          } else if (stat.isFile()) {
            files.push({ name: item, path: itemPath, size: stat.size });
          }
        } catch (error) {
          this.stats.errors.push({
            path: itemPath,
            error: error.message
          });
        }
      }

      // معالجة الملفات
      for (const file of files) {
        await this.processFile(file, projectId, folderId || parentFolderId);
      }

      // معالجة المجلدات الفرعية بشكل متكرر
      for (const folderPath of folders) {
        await this.scanDirectory(folderPath, projectId, folderId, depth + 1);
      }

      // تحديث عدد الملفات في المجلد
      if (folderId) {
        this.db.prepare('UPDATE folders SET file_count = ? WHERE id = ?')
          .run(files.length, folderId);
      }
    } catch (error) {
      console.error(`Error scanning directory ${dirPath}:`, error);
      this.stats.errors.push({
        path: dirPath,
        error: error.message
      });
    }
  }

  /**
   * معالجة ملف واحد
   */
  async processFile(file, projectId, folderId) {
    try {
      // تحليل الملف
      const analysis = this.analyzer.analyzeFile(file.path);

      // حفظ في قاعدة البيانات
      this.db.addFile({
        project_id: projectId,
        name: file.name,
        original_path: file.path,
        extension: analysis.extension,
        size: file.size,
        type: analysis.type,
        description: analysis.description,
        code_analysis: analysis.codeAnalysis
      });

      this.stats.totalFiles++;
      this.stats.processedFiles++;

      // تحديث إحصائيات نوع الملف
      if (!this.stats.filesByType[analysis.type]) {
        this.stats.filesByType[analysis.type] = 0;
      }
      this.stats.filesByType[analysis.type]++;

      // طباعة التقدم
      if (this.stats.processedFiles % 10 === 0) {
        console.log(`  ✓ Processed ${this.stats.processedFiles} files...`);
      }
    } catch (error) {
      console.error(`Error processing file ${file.path}:`, error);
      this.stats.errors.push({
        path: file.path,
        error: error.message
      });
    }
  }

  /**
   * تحديد ما إذا كان يجب تجاهل الملف أو المجلد
   */
  shouldIgnore(itemName) {
    const ignoreList = [
      'node_modules',
      '.git',
      '.svn',
      '.hg',
      '.DS_Store',
      'Thumbs.db',
      '__pycache__',
      '.pytest_cache',
      '.mypy_cache',
      'venv',
      'env',
      '.venv',
      '.env',
      'dist',
      'build',
      '.next',
      '.nuxt',
      'coverage',
      '.cache',
      '.vscode',
      '.idea',
      '*.pyc',
      '*.pyo',
      '*.pyd',
      '.Python'
    ];

    return ignoreList.some(pattern => {
      if (pattern.startsWith('*')) {
        return itemName.endsWith(pattern.slice(1));
      }
      return itemName === pattern;
    });
  }

  /**
   * إنشاء نسخة منظمة من المشروع
   */
  async createOrganizedCopy(projectId, outputPath) {
    try {
      const project = this.db.getProject(projectId);
      if (!project) {
        throw new Error('Project not found');
      }

      // إنشاء مجلد الإخراج
      const organizedPath = join(outputPath, `${project.name}_organized`);
      if (!existsSync(organizedPath)) {
        mkdirSync(organizedPath, { recursive: true });
      }

      // الحصول على جميع الملفات
      const files = this.db.getProjectFiles(projectId);
      const folders = this.db.getProjectFolders(projectId);

      // إنشاء المجلدات المنظمة حسب النوع
      const categorizedPath = join(organizedPath, 'by_type');
      const originalStructurePath = join(organizedPath, 'original_structure');

      // نسخ مع الحفاظ على البنية الأصلية
      for (const file of files) {
        if (existsSync(file.original_path)) {
          // البنية الأصلية
          const relativePath = relative(project.path, file.original_path);
          const targetPath = join(originalStructurePath, relativePath);
          const targetDir = dirname(targetPath);

          if (!existsSync(targetDir)) {
            mkdirSync(targetDir, { recursive: true });
          }

          copyFileSync(file.original_path, targetPath);

          // البنية المصنفة حسب النوع
          const typePath = join(categorizedPath, file.type.replace(/\s+/g, '_'));
          if (!existsSync(typePath)) {
            mkdirSync(typePath, { recursive: true });
          }

          const categoryTarget = join(typePath, file.name);
          copyFileSync(file.original_path, categoryTarget);
        }
      }

      // إنشاء ملف تقرير
      await this.createReport(projectId, organizedPath);

      this.db.addLog(projectId, 'organize', `Created organized copy at: ${organizedPath}`);

      return {
        success: true,
        outputPath: organizedPath
      };
    } catch (error) {
      console.error('Error creating organized copy:', error);
      throw error;
    }
  }

  /**
   * إنشاء تقرير مفصل
   */
  async createReport(projectId, outputPath) {
    const project = this.db.getProject(projectId);
    const files = this.db.getProjectFiles(projectId);
    const stats = this.db.getProjectStats(projectId);

    let report = `# Project Analysis Report: ${project.name}\n\n`;
    report += `Generated: ${new Date().toLocaleString()}\n\n`;
    report += `## Overview\n\n`;
    report += `- **Total Files**: ${project.total_files}\n`;
    report += `- **Total Folders**: ${project.total_folders}\n`;
    report += `- **Source Path**: ${project.path}\n\n`;

    report += `## Files by Type\n\n`;
    for (const { type, count, total_size } of stats.filesByType) {
      const sizeMB = (total_size / 1024 / 1024).toFixed(2);
      report += `- **${type}**: ${count} files (${sizeMB} MB)\n`;
    }

    report += `\n## Files by Extension\n\n`;
    for (const { extension, count } of stats.filesByExtension) {
      report += `- **${extension || 'no extension'}**: ${count} files\n`;
    }

    report += `\n## Detailed File List\n\n`;
    for (const file of files.slice(0, 100)) {
      report += `### ${file.name}\n\n`;
      report += `- **Type**: ${file.type}\n`;
      report += `- **Size**: ${(file.size / 1024).toFixed(2)} KB\n`;
      if (file.description) {
        report += `- **Description**: ${file.description}\n`;
      }
      if (file.code_analysis) {
        report += `- **Analysis**: ${file.code_analysis}\n`;
      }
      report += `\n`;
    }

    // حفظ التقرير
    const reportPath = join(outputPath, 'REPORT.md');
    require('fs').writeFileSync(reportPath, report);

    return reportPath;
  }

  /**
   * الحصول على إحصائيات المشروع
   */
  getProjectStatistics(projectId) {
    const project = this.db.getProject(projectId);
    const stats = this.db.getProjectStats(projectId);
    const logs = this.db.getProjectLogs(projectId);

    return {
      project,
      stats,
      logs: logs.slice(0, 10)
    };
  }
}

export default FileOrganizer;
