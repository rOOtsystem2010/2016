// ========================================
// Global State
// ========================================

let currentProjects = [];
let isProcessing = false;

// ========================================
// DOM Elements
// ========================================

const folderPathInput = document.getElementById('folderPath');
const projectNameInput = document.getElementById('projectName');
const validateBtn = document.getElementById('validateBtn');
const organizeBtn = document.getElementById('organizeBtn');
const pathValidation = document.getElementById('pathValidation');
const progressSection = document.getElementById('progressSection');
const progressFill = document.getElementById('progressFill');
const progressText = document.getElementById('progressText');
const projectsList = document.getElementById('projectsList');
const refreshBtn = document.getElementById('refreshBtn');
const projectModal = document.getElementById('projectModal');
const closeModal = document.getElementById('closeModal');
const modalBody = document.getElementById('modalBody');
const modalTitle = document.getElementById('modalTitle');
const statusDot = document.getElementById('statusDot');
const statusText = document.getElementById('statusText');

// Stats elements
const totalProjectsEl = document.getElementById('totalProjects');
const totalFilesEl = document.getElementById('totalFiles');
const totalFoldersEl = document.getElementById('totalFolders');

// ========================================
// Initialization
// ========================================

document.addEventListener('DOMContentLoaded', () => {
    console.log('File Organizer System - Frontend Loaded');

    // Check system health
    checkSystemHealth();

    // Load initial data
    loadStats();
    loadProjects();

    // Event listeners
    validateBtn.addEventListener('click', validatePath);
    organizeBtn.addEventListener('click', startOrganizing);
    refreshBtn.addEventListener('click', refreshData);
    closeModal.addEventListener('click', hideModal);

    // Close modal on outside click
    projectModal.addEventListener('click', (e) => {
        if (e.target === projectModal) {
            hideModal();
        }
    });

    // Auto-refresh every 5 seconds
    setInterval(() => {
        if (!isProcessing) {
            loadStats();
        }
    }, 5000);
});

// ========================================
// API Functions
// ========================================

async function apiCall(endpoint, options = {}) {
    try {
        const response = await fetch(`/api${endpoint}`, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                ...options.headers,
            },
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'Request failed');
        }

        return data;
    } catch (error) {
        console.error('API Error:', error);
        showNotification('حدث خطأ: ' + error.message, 'error');
        throw error;
    }
}

async function checkSystemHealth() {
    try {
        const result = await apiCall('/health');
        if (result.success) {
            updateStatus('جاهز', 'success');
        }
    } catch (error) {
        updateStatus('خطأ في الاتصال', 'error');
    }
}

async function loadStats() {
    try {
        const result = await apiCall('/stats');

        if (result.success) {
            totalProjectsEl.textContent = result.data.totalProjects;
            totalFilesEl.textContent = formatNumber(result.data.totalFiles);
            totalFoldersEl.textContent = formatNumber(result.data.totalFolders);
        }
    } catch (error) {
        console.error('Failed to load stats:', error);
    }
}

async function loadProjects() {
    try {
        const result = await apiCall('/projects');

        if (result.success) {
            currentProjects = result.data;
            renderProjects(result.data);
        }
    } catch (error) {
        console.error('Failed to load projects:', error);
    }
}

async function validatePath() {
    const path = folderPathInput.value.trim();

    if (!path) {
        showValidation('الرجاء إدخال مسار صحيح', false);
        return;
    }

    validateBtn.innerHTML = '<span class="loading"></span> جارِ التحقق...';
    validateBtn.disabled = true;

    try {
        const result = await apiCall('/validate-path', {
            method: 'POST',
            body: JSON.stringify({ path }),
        });

        if (result.success && result.data.exists) {
            showValidation('✓ المسار صحيح: ' + result.data.path, true);
            organizeBtn.disabled = false;
        } else {
            showValidation('✗ المسار غير موجود أو غير صالح', false);
            organizeBtn.disabled = true;
        }
    } catch (error) {
        showValidation('✗ فشل التحقق من المسار', false);
        organizeBtn.disabled = true;
    } finally {
        validateBtn.innerHTML = '✓ تحقق';
        validateBtn.disabled = false;
    }
}

async function startOrganizing() {
    const path = folderPathInput.value.trim();
    const name = projectNameInput.value.trim() || null;

    if (!path) {
        showNotification('الرجاء إدخال مسار المجلد', 'error');
        return;
    }

    isProcessing = true;
    updateStatus('جارِ المعالجة...', 'processing');

    // Show progress section
    progressSection.style.display = 'block';
    progressFill.style.width = '0%';
    progressText.textContent = 'جارِ بدء عملية الترتيب...';

    organizeBtn.disabled = true;
    organizeBtn.innerHTML = '<span class="loading"></span> جارِ الترتيب...';

    try {
        // Start organizing
        const result = await apiCall('/organize', {
            method: 'POST',
            body: JSON.stringify({ path, name }),
        });

        if (result.success) {
            showNotification('✓ تم بدء عملية الترتيب بنجاح!', 'success');

            // Simulate progress (since the actual process runs in background)
            simulateProgress();

            // Wait a bit then refresh
            setTimeout(() => {
                refreshData();
                progressSection.style.display = 'none';
                isProcessing = false;
                updateStatus('جاهز', 'success');

                // Clear inputs
                folderPathInput.value = '';
                projectNameInput.value = '';
                pathValidation.style.display = 'none';
                organizeBtn.disabled = true;
            }, 3000);
        }
    } catch (error) {
        showNotification('✗ فشلت عملية الترتيب', 'error');
        progressSection.style.display = 'none';
        isProcessing = false;
        updateStatus('جاهز', 'success');
    } finally {
        organizeBtn.disabled = false;
        organizeBtn.innerHTML = '🚀 بدء الترتيب';
    }
}

async function loadProjectDetails(projectId) {
    try {
        const result = await apiCall(`/projects/${projectId}`);

        if (result.success) {
            displayProjectDetails(result.data);
        }
    } catch (error) {
        console.error('Failed to load project details:', error);
    }
}

async function deleteProject(projectId) {
    if (!confirm('هل أنت متأكد من حذف هذا المشروع؟')) {
        return;
    }

    try {
        const result = await apiCall(`/projects/${projectId}`, {
            method: 'DELETE',
        });

        if (result.success) {
            showNotification('✓ تم حذف المشروع بنجاح', 'success');
            refreshData();
        }
    } catch (error) {
        showNotification('✗ فشل حذف المشروع', 'error');
    }
}

// ========================================
// UI Functions
// ========================================

function renderProjects(projects) {
    if (!projects || projects.length === 0) {
        projectsList.innerHTML = '<p class="empty-state">لا توجد مشاريع بعد. ابدأ بإضافة مسار مجلد جديد!</p>';
        return;
    }

    projectsList.innerHTML = projects.map(project => `
        <div class="project-item" data-id="${project.id}">
            <div class="project-header">
                <div>
                    <div class="project-title">📁 ${escapeHtml(project.name)}</div>
                    <div class="project-path">${escapeHtml(project.path)}</div>
                </div>
                <span class="project-status status-${project.status}">${getStatusText(project.status)}</span>
            </div>
            <div class="project-stats">
                <span>📄 ${formatNumber(project.total_files)} ملف</span>
                <span>📁 ${formatNumber(project.total_folders)} مجلد</span>
                <span>🕒 ${formatDate(project.updated_at)}</span>
            </div>
            <div class="project-actions">
                <button class="btn-view" onclick="loadProjectDetails(${project.id})">
                    👁️ عرض التفاصيل
                </button>
                <button class="btn-delete" onclick="deleteProject(${project.id})">
                    🗑️ حذف
                </button>
            </div>
        </div>
    `).join('');
}

function displayProjectDetails(data) {
    const { project, files, folders, stats } = data;

    modalTitle.textContent = `تفاصيل المشروع: ${project.name}`;

    let html = `
        <div class="detail-section">
            <h3>📊 معلومات عامة</h3>
            <div class="detail-grid">
                <div class="detail-item">
                    <div class="detail-label">إجمالي الملفات</div>
                    <div class="detail-value">${formatNumber(project.total_files)}</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">إجمالي المجلدات</div>
                    <div class="detail-value">${formatNumber(project.total_folders)}</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">الحالة</div>
                    <div class="detail-value">${getStatusText(project.status)}</div>
                </div>
                <div class="detail-item">
                    <div class="detail-label">تاريخ الإنشاء</div>
                    <div class="detail-value">${formatDate(project.created_at)}</div>
                </div>
            </div>
        </div>

        <div class="detail-section">
            <h3>📈 توزيع الملفات حسب النوع</h3>
            <div class="detail-grid">
                ${stats.filesByType.map(type => `
                    <div class="detail-item">
                        <div class="detail-label">${escapeHtml(type.type)}</div>
                        <div class="detail-value">${type.count} ملف (${(type.total_size / 1024 / 1024).toFixed(2)} MB)</div>
                    </div>
                `).join('')}
            </div>
        </div>

        <div class="detail-section">
            <h3>📄 قائمة الملفات (أول 50 ملف)</h3>
            <div class="file-list">
                ${files.slice(0, 50).map(file => `
                    <div class="file-item">
                        <div class="file-name">${escapeHtml(file.name)}</div>
                        <div class="file-description">
                            <strong>النوع:</strong> ${escapeHtml(file.type)} |
                            <strong>الحجم:</strong> ${(file.size / 1024).toFixed(2)} KB
                        </div>
                        ${file.description ? `
                            <div class="file-description">
                                <strong>الوصف:</strong> ${escapeHtml(file.description)}
                            </div>
                        ` : ''}
                    </div>
                `).join('')}
            </div>
        </div>
    `;

    modalBody.innerHTML = html;
    showModal();
}

function showModal() {
    projectModal.classList.add('show');
}

function hideModal() {
    projectModal.classList.remove('show');
}

function showValidation(message, isValid) {
    pathValidation.textContent = message;
    pathValidation.className = 'path-validation ' + (isValid ? 'valid' : 'invalid');
}

function showNotification(message, type = 'info') {
    // Simple console log for now
    console.log(`[${type.toUpperCase()}] ${message}`);

    // You can add a toast notification library here
    alert(message);
}

function updateStatus(text, status) {
    statusText.textContent = text;

    const colors = {
        success: '#10b981',
        error: '#ef4444',
        processing: '#f59e0b',
    };

    statusDot.style.background = colors[status] || colors.success;
}

function simulateProgress() {
    let progress = 0;
    const messages = [
        'جارِ فحص الملفات...',
        'جارِ تحليل الأكواد...',
        'جارِ ترتيب المجلدات...',
        'جارِ حفظ البيانات...',
        'اكتمل!'
    ];

    const interval = setInterval(() => {
        progress += 20;
        progressFill.style.width = progress + '%';
        progressText.textContent = messages[Math.floor(progress / 20)];

        if (progress >= 100) {
            clearInterval(interval);
        }
    }, 600);
}

function refreshData() {
    loadStats();
    loadProjects();
    showNotification('✓ تم تحديث البيانات', 'success');
}

// ========================================
// Utility Functions
// ========================================

function formatNumber(num) {
    if (num >= 1000000) {
        return (num / 1000000).toFixed(1) + 'M';
    } else if (num >= 1000) {
        return (num / 1000).toFixed(1) + 'K';
    }
    return num.toString();
}

function formatDate(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now - date;

    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (minutes < 1) return 'الآن';
    if (minutes < 60) return `منذ ${minutes} دقيقة`;
    if (hours < 24) return `منذ ${hours} ساعة`;
    if (days < 7) return `منذ ${days} يوم`;

    return date.toLocaleDateString('ar-SA');
}

function getStatusText(status) {
    const statusMap = {
        pending: 'قيد الانتظار',
        completed: 'مكتمل',
        error: 'خطأ',
        processing: 'جارِ المعالجة'
    };

    return statusMap[status] || status;
}

function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Make functions globally accessible
window.loadProjectDetails = loadProjectDetails;
window.deleteProject = deleteProject;
