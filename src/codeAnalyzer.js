import { readFileSync } from 'fs';
import { extname } from 'path';

/**
 * Code Analyzer - محلل الأكواد الذكي
 * يقوم بقراءة الملفات وتحليل محتواها وإنشاء وصف تفصيلي
 */
class CodeAnalyzer {
  constructor() {
    // أنواع الملفات المدعومة
    this.supportedExtensions = {
      // Programming Languages
      '.js': 'JavaScript',
      '.jsx': 'React JSX',
      '.ts': 'TypeScript',
      '.tsx': 'React TSX',
      '.py': 'Python',
      '.java': 'Java',
      '.cpp': 'C++',
      '.c': 'C',
      '.cs': 'C#',
      '.php': 'PHP',
      '.rb': 'Ruby',
      '.go': 'Go',
      '.rs': 'Rust',
      '.swift': 'Swift',
      '.kt': 'Kotlin',
      '.scala': 'Scala',
      '.r': 'R',
      '.m': 'MATLAB',
      '.pl': 'Perl',
      '.sh': 'Shell Script',
      '.bash': 'Bash Script',
      '.sql': 'SQL',

      // Web
      '.html': 'HTML',
      '.htm': 'HTML',
      '.css': 'CSS',
      '.scss': 'SCSS',
      '.sass': 'Sass',
      '.less': 'Less',
      '.vue': 'Vue',
      '.svelte': 'Svelte',

      // Config & Data
      '.json': 'JSON',
      '.xml': 'XML',
      '.yaml': 'YAML',
      '.yml': 'YAML',
      '.toml': 'TOML',
      '.ini': 'INI',
      '.env': 'Environment',
      '.config': 'Config',

      // Documentation
      '.md': 'Markdown',
      '.txt': 'Text',
      '.pdf': 'PDF',
      '.doc': 'Word Document',
      '.docx': 'Word Document',

      // Other
      '.gitignore': 'Git Ignore',
      '.dockerfile': 'Dockerfile',
      'dockerfile': 'Dockerfile',
      'makefile': 'Makefile'
    };

    // الحد الأقصى لحجم الملف (5MB)
    this.maxFileSize = 5 * 1024 * 1024;
  }

  /**
   * تحليل ملف
   */
  analyzeFile(filePath) {
    try {
      const ext = extname(filePath).toLowerCase();
      const fileType = this.getFileType(ext, filePath);

      const analysis = {
        type: fileType,
        extension: ext,
        description: '',
        codeAnalysis: '',
        functions: [],
        classes: [],
        imports: [],
        comments: [],
        complexity: 'low',
        linesOfCode: 0,
        error: null
      };

      // قراءة محتوى الملف
      const content = this.readFileSafely(filePath);

      if (!content) {
        analysis.description = `${fileType} file (binary or too large)`;
        return analysis;
      }

      analysis.linesOfCode = content.split('\n').length;

      // تحليل حسب نوع الملف
      switch (ext) {
        case '.js':
        case '.jsx':
        case '.ts':
        case '.tsx':
          this.analyzeJavaScript(content, analysis);
          break;
        case '.py':
          this.analyzePython(content, analysis);
          break;
        case '.java':
          this.analyzeJava(content, analysis);
          break;
        case '.html':
        case '.htm':
          this.analyzeHTML(content, analysis);
          break;
        case '.css':
        case '.scss':
        case '.sass':
          this.analyzeCSS(content, analysis);
          break;
        case '.json':
          this.analyzeJSON(content, analysis);
          break;
        case '.md':
          this.analyzeMarkdown(content, analysis);
          break;
        case '.sql':
          this.analyzeSQL(content, analysis);
          break;
        case '.php':
          this.analyzePHP(content, analysis);
          break;
        default:
          this.analyzeGeneric(content, analysis);
      }

      // تحديد مستوى التعقيد
      this.calculateComplexity(analysis);

      return analysis;
    } catch (error) {
      return {
        type: 'Unknown',
        extension: extname(filePath),
        description: 'Error analyzing file',
        codeAnalysis: '',
        error: error.message
      };
    }
  }

  /**
   * قراءة الملف بشكل آمن
   */
  readFileSafely(filePath) {
    try {
      const stats = require('fs').statSync(filePath);

      if (stats.size > this.maxFileSize) {
        return null;
      }

      return readFileSync(filePath, 'utf-8');
    } catch (error) {
      // الملف ثنائي أو غير قابل للقراءة
      return null;
    }
  }

  /**
   * تحديد نوع الملف
   */
  getFileType(ext, filePath) {
    const fileName = filePath.toLowerCase().split('/').pop();

    if (this.supportedExtensions[fileName]) {
      return this.supportedExtensions[fileName];
    }

    return this.supportedExtensions[ext] || 'Unknown';
  }

  /**
   * تحليل JavaScript/TypeScript
   */
  analyzeJavaScript(content, analysis) {
    // البحث عن الدوال
    const functionRegex = /(?:function\s+(\w+)|const\s+(\w+)\s*=\s*(?:async\s*)?\([^)]*\)\s*=>|(\w+)\s*:\s*(?:async\s*)?\([^)]*\)\s*=>)/g;
    let match;
    while ((match = functionRegex.exec(content)) !== null) {
      const funcName = match[1] || match[2] || match[3];
      if (funcName) analysis.functions.push(funcName);
    }

    // البحث عن الكلاسات
    const classRegex = /class\s+(\w+)/g;
    while ((match = classRegex.exec(content)) !== null) {
      analysis.classes.push(match[1]);
    }

    // البحث عن الـ imports
    const importRegex = /import\s+.*?\s+from\s+['"]([^'"]+)['"]/g;
    while ((match = importRegex.exec(content)) !== null) {
      analysis.imports.push(match[1]);
    }

    // البحث عن التعليقات
    const commentRegex = /\/\*\*?([\s\S]*?)\*\/|\/\/(.*?)$/gm;
    while ((match = commentRegex.exec(content)) !== null) {
      const comment = (match[1] || match[2]).trim();
      if (comment) analysis.comments.push(comment);
    }

    // إنشاء الوصف
    let desc = [];
    if (analysis.classes.length > 0) {
      desc.push(`Contains ${analysis.classes.length} class(es): ${analysis.classes.slice(0, 3).join(', ')}`);
    }
    if (analysis.functions.length > 0) {
      desc.push(`${analysis.functions.length} function(s): ${analysis.functions.slice(0, 5).join(', ')}`);
    }
    if (analysis.imports.length > 0) {
      desc.push(`Imports from: ${analysis.imports.slice(0, 3).join(', ')}`);
    }

    analysis.description = desc.join('. ') || `${analysis.type} file with ${analysis.linesOfCode} lines`;
    analysis.codeAnalysis = this.generateCodeSummary(analysis);
  }

  /**
   * تحليل Python
   */
  analyzePython(content, analysis) {
    // البحث عن الدوال
    const functionRegex = /def\s+(\w+)\s*\(/g;
    let match;
    while ((match = functionRegex.exec(content)) !== null) {
      analysis.functions.push(match[1]);
    }

    // البحث عن الكلاسات
    const classRegex = /class\s+(\w+)/g;
    while ((match = classRegex.exec(content)) !== null) {
      analysis.classes.push(match[1]);
    }

    // البحث عن الـ imports
    const importRegex = /(?:import|from)\s+(\w+)/g;
    while ((match = importRegex.exec(content)) !== null) {
      analysis.imports.push(match[1]);
    }

    let desc = [];
    if (analysis.classes.length > 0) {
      desc.push(`Python class(es): ${analysis.classes.join(', ')}`);
    }
    if (analysis.functions.length > 0) {
      desc.push(`${analysis.functions.length} function(s)`);
    }

    analysis.description = desc.join('. ') || `Python file with ${analysis.linesOfCode} lines`;
    analysis.codeAnalysis = this.generateCodeSummary(analysis);
  }

  /**
   * تحليل Java
   */
  analyzeJava(content, analysis) {
    const classRegex = /(?:public\s+)?class\s+(\w+)/g;
    const methodRegex = /(?:public|private|protected)?\s+(?:static\s+)?(?:\w+\s+)+(\w+)\s*\([^)]*\)/g;

    let match;
    while ((match = classRegex.exec(content)) !== null) {
      analysis.classes.push(match[1]);
    }

    while ((match = methodRegex.exec(content)) !== null) {
      analysis.functions.push(match[1]);
    }

    analysis.description = `Java class with ${analysis.functions.length} method(s)`;
    analysis.codeAnalysis = this.generateCodeSummary(analysis);
  }

  /**
   * تحليل HTML
   */
  analyzeHTML(content, analysis) {
    const titleMatch = content.match(/<title>(.*?)<\/title>/i);
    const scriptCount = (content.match(/<script/gi) || []).length;
    const styleCount = (content.match(/<style/gi) || []).length;
    const formCount = (content.match(/<form/gi) || []).length;

    let desc = [];
    if (titleMatch) desc.push(`Title: "${titleMatch[1]}"`);
    if (scriptCount > 0) desc.push(`${scriptCount} script tag(s)`);
    if (styleCount > 0) desc.push(`${styleCount} style tag(s)`);
    if (formCount > 0) desc.push(`${formCount} form(s)`);

    analysis.description = desc.join(', ') || 'HTML document';
    analysis.codeAnalysis = `HTML page with ${analysis.linesOfCode} lines`;
  }

  /**
   * تحليل CSS
   */
  analyzeCSS(content, analysis) {
    const selectorRegex = /([.#]?[\w-]+)\s*\{/g;
    const selectors = [];
    let match;

    while ((match = selectorRegex.exec(content)) !== null) {
      selectors.push(match[1]);
    }

    analysis.description = `CSS file with ${selectors.length} selector(s)`;
    analysis.codeAnalysis = `Contains styling rules for: ${selectors.slice(0, 5).join(', ')}`;
  }

  /**
   * تحليل JSON
   */
  analyzeJSON(content, analysis) {
    try {
      const json = JSON.parse(content);
      const keys = Object.keys(json);

      analysis.description = `JSON with ${keys.length} top-level key(s): ${keys.slice(0, 5).join(', ')}`;
      analysis.codeAnalysis = `Structured data file`;
    } catch (error) {
      analysis.description = 'JSON file (invalid format)';
    }
  }

  /**
   * تحليل Markdown
   */
  analyzeMarkdown(content, analysis) {
    const headings = content.match(/^#{1,6}\s+.+$/gm) || [];
    const codeBlocks = content.match(/```[\s\S]*?```/g) || [];

    analysis.description = `Markdown with ${headings.length} heading(s) and ${codeBlocks.length} code block(s)`;
    analysis.codeAnalysis = 'Documentation file';
  }

  /**
   * تحليل SQL
   */
  analyzeSQL(content, analysis) {
    const createCount = (content.match(/CREATE\s+TABLE/gi) || []).length;
    const selectCount = (content.match(/SELECT/gi) || []).length;
    const insertCount = (content.match(/INSERT\s+INTO/gi) || []).length;

    analysis.description = `SQL with ${createCount} CREATE, ${selectCount} SELECT, ${insertCount} INSERT statement(s)`;
    analysis.codeAnalysis = 'Database query/schema file';
  }

  /**
   * تحليل PHP
   */
  analyzePHP(content, analysis) {
    const functionRegex = /function\s+(\w+)/g;
    const classRegex = /class\s+(\w+)/g;

    let match;
    while ((match = functionRegex.exec(content)) !== null) {
      analysis.functions.push(match[1]);
    }
    while ((match = classRegex.exec(content)) !== null) {
      analysis.classes.push(match[1]);
    }

    analysis.description = `PHP file with ${analysis.functions.length} function(s) and ${analysis.classes.length} class(es)`;
    analysis.codeAnalysis = this.generateCodeSummary(analysis);
  }

  /**
   * تحليل عام
   */
  analyzeGeneric(content, analysis) {
    const words = content.split(/\s+/).length;
    analysis.description = `Text file with ${analysis.linesOfCode} lines and ${words} words`;
    analysis.codeAnalysis = 'General text file';
  }

  /**
   * إنشاء ملخص الكود
   */
  generateCodeSummary(analysis) {
    let summary = [];

    if (analysis.classes.length > 0) {
      summary.push(`Classes: ${analysis.classes.join(', ')}`);
    }
    if (analysis.functions.length > 0) {
      summary.push(`Functions: ${analysis.functions.slice(0, 10).join(', ')}`);
    }
    if (analysis.imports.length > 0) {
      summary.push(`Dependencies: ${analysis.imports.slice(0, 5).join(', ')}`);
    }

    summary.push(`Lines of code: ${analysis.linesOfCode}`);

    return summary.join(' | ');
  }

  /**
   * حساب مستوى التعقيد
   */
  calculateComplexity(analysis) {
    let complexityScore = 0;

    complexityScore += analysis.functions.length * 2;
    complexityScore += analysis.classes.length * 5;
    complexityScore += Math.floor(analysis.linesOfCode / 100);

    if (complexityScore < 10) {
      analysis.complexity = 'low';
    } else if (complexityScore < 30) {
      analysis.complexity = 'medium';
    } else {
      analysis.complexity = 'high';
    }
  }
}

export default CodeAnalyzer;
