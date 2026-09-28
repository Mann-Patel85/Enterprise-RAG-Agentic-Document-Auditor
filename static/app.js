// App State
const state = {
    auditChecklist: [],
    auditResults: {},
    documents: [],
    isAuditing: false,
    isQuerying: false
};

// DOM Elements
const elements = {
    navButtons: document.querySelectorAll('.nav-item'),
    tabContents: document.querySelectorAll('.tab-content'),
    pageTitle: document.getElementById('page-title'),
    pageDesc: document.getElementById('page-desc'),
    auditCardsContainer: document.getElementById('audit-cards-container'),
    runFullAuditBtn: document.getElementById('run-full-audit-btn'),
    refreshStatusBtn: document.getElementById('refresh-status-btn'),
    statDocsCount: document.getElementById('stat-docs-count'),
    chatMessages: document.getElementById('chat-messages'),
    queryInput: document.getElementById('query-input'),
    sendQueryBtn: document.getElementById('send-query-btn'),
    citationContainer: document.getElementById('citation-container'),
    pdfDropzone: document.getElementById('pdf-dropzone'),
    fileUploadInput: document.getElementById('file-upload-input'),
    browseBtn: document.getElementById('browse-btn'),
    uploadStatus: document.getElementById('upload-status'),
    documentsListContainer: document.getElementById('documents-list-container'),
    reindexBtn: document.getElementById('reindex-btn'),
    reportMarkdownView: document.getElementById('report-markdown-view'),
    copyReportBtn: document.getElementById('copy-report-btn'),
    printReportBtn: document.getElementById('print-report-btn'),
    auditModal: document.getElementById('audit-modal'),
    modalCloseBtn: document.getElementById('modal-close-btn'),
    modalDomainBadge: document.getElementById('modal-domain-badge'),
    modalDomainTitle: document.getElementById('modal-domain-title'),
    modalFindingText: document.getElementById('modal-finding-text'),
    modalSourcesList: document.getElementById('modal-sources-list')
};

// Titles per tab
const tabMeta = {
    'audit-tab': {
        title: 'Executive Compliance Audit',
        desc: 'Automated hierarchical document analysis and legal risk scoring'
    },
    'query-tab': {
        title: 'Clause Inspector & Query Assistant',
        desc: 'Deep-dive contract questioning with Auto-Merging hierarchical citations'
    },
    'documents-tab': {
        title: 'Document Repository Management',
        desc: 'Ingest and index enterprise legal PDFs and regulatory policies'
    },
    'report-tab': {
        title: 'Comprehensive Audit Report',
        desc: 'Exportable executive summary and detailed clause verification'
    }
};

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
    setupTabNavigation();
    setupChat();
    setupFileUpload();
    setupModal();
    setupReportActions();
    
    await loadInitialData();
});

// Tab Navigation
function setupTabNavigation() {
    elements.navButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const targetTab = btn.getAttribute('data-tab');
            
            elements.navButtons.forEach(b => b.classList.remove('active'));
            elements.tabContents.forEach(c => c.classList.remove('active'));
            
            btn.classList.add('active');
            const content = document.getElementById(targetTab);
            if (content) content.classList.add('active');
            
            if (tabMeta[targetTab]) {
                elements.pageTitle.textContent = tabMeta[targetTab].title;
                elements.pageDesc.textContent = tabMeta[targetTab].desc;
            }

            if (targetTab === 'report-tab') {
                loadReport();
            }
        });
    });
}

// Load Initial Data
async function loadInitialData() {
    try {
        await Promise.all([
            fetchStatus(),
            fetchAuditChecklist(),
            fetchDocuments()
        ]);
    } catch (err) {
        console.error('Initialization error:', err);
    }
}

async function fetchStatus() {
    try {
        const res = await fetch('/api/status');
        const data = await res.json();
        if (data.documents_count !== undefined) {
            elements.statDocsCount.textContent = `${data.documents_count} PDFs (${data.pages_count || 36} Pages)`;
        }
    } catch (e) {
        console.error('Status fetch failed:', e);
    }
}

async function fetchDocuments() {
    try {
        const res = await fetch('/api/documents');
        const docs = await res.json();
        state.documents = docs;
        renderDocumentsList(docs);
    } catch (e) {
        console.error('Failed to fetch documents:', e);
    }
}

function renderDocumentsList(docs) {
    if (!docs || docs.length === 0) {
        elements.documentsListContainer.innerHTML = `
            <div class="empty-state">
                <i data-lucide="file-x"></i>
                <p>No documents found in repository.</p>
            </div>
        `;
        lucide.createIcons();
        return;
    }

    elements.documentsListContainer.innerHTML = docs.map(doc => `
        <div class="file-row">
            <div class="file-row-left">
                <i data-lucide="file-text"></i>
                <div>
                    <span>${doc.name}</span>
                </div>
            </div>
            <span class="file-size">${formatBytes(doc.size)}</span>
        </div>
    `).join('');

    lucide.createIcons();
}

function formatBytes(bytes) {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

// Fetch Audit Checklist
async function fetchAuditChecklist() {
    try {
        const res = await fetch('/api/audit-checklist');
        const checklist = await res.json();
        state.auditChecklist = checklist;
        renderAuditCards(checklist);
    } catch (e) {
        console.error('Checklist error:', e);
    }
}

function renderAuditCards(checklist) {
    elements.auditCardsContainer.innerHTML = checklist.map((item, idx) => {
        const result = state.auditResults[item.domain];
        const riskClass = getRiskClass(result?.finding);
        const riskLabel = getRiskLabel(result?.finding);

        return `
            <div class="audit-card" data-domain="${item.domain}">
                <div class="audit-card-top">
                    <h4 class="audit-domain-title">${item.domain}</h4>
                    <span class="risk-badge ${riskClass}">${riskLabel}</span>
                </div>
                <div class="audit-preview">
                    ${result ? marked.parse(result.finding.slice(0, 240) + '...') : '<p class="text-dim">Audit check pending. Click "Audit Domain" or "Run Full Audit".</p>'}
                </div>
                <div class="audit-card-actions">
                    <span class="sources-count-badge">
                        <i data-lucide="bookmark"></i> ${result?.sources?.length || 0} Evidence Chunks
                    </span>
                    <div style="display: flex; gap: 8px;">
                        ${result ? `<button class="btn btn-sm btn-outline view-details-btn" data-domain="${item.domain}">Inspect</button>` : ''}
                        <button class="btn btn-sm btn-primary run-domain-btn" data-domain="${item.domain}" data-query="${item.query}">
                            ${result ? 'Re-Audit' : 'Audit Domain'}
                        </button>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    lucide.createIcons();

    // Attach domain button listeners
    document.querySelectorAll('.run-domain-btn').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const domain = btn.getAttribute('data-domain');
            const query = btn.getAttribute('data-query');
            await runDomainAudit(domain, query, btn);
        });
    });

    document.querySelectorAll('.view-details-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const domain = btn.getAttribute('data-domain');
            openAuditModal(domain);
        });
    });
}

function getRiskClass(text) {
    if (!text) return 'pending';
    const upper = text.toUpperCase();
    if (upper.includes('CRITICAL')) return 'critical';
    if (upper.includes('HIGH')) return 'high';
    if (upper.includes('MEDIUM')) return 'medium';
    if (upper.includes('LOW')) return 'low';
    return 'pending';
}

function getRiskLabel(text) {
    if (!text) return 'PENDING';
    const upper = text.toUpperCase();
    if (upper.includes('CRITICAL')) return 'CRITICAL RISK';
    if (upper.includes('HIGH')) return 'HIGH RISK';
    if (upper.includes('MEDIUM')) return 'MEDIUM RISK';
    if (upper.includes('LOW')) return 'LOW RISK';
    return 'EVALUATED';
}

// Run Domain Audit
async function runDomainAudit(domain, query, btnElement) {
    if (btnElement) {
        btnElement.disabled = true;
        btnElement.innerHTML = `<i data-lucide="loader-2" class="spin"></i> Auditing...`;
        lucide.createIcons();
    }

    try {
        const res = await fetch('/api/audit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ domain, query })
        });
        const data = await res.json();
        state.auditResults[domain] = data;
        renderAuditCards(state.auditChecklist);
        updateCitations(data.sources);
    } catch (err) {
        alert(`Failed to audit ${domain}: ` + err.message);
    } finally {
        if (btnElement) btnElement.disabled = false;
    }
}

// Full Audit Run
elements.runFullAuditBtn.addEventListener('click', async () => {
    elements.runFullAuditBtn.disabled = true;
    elements.runFullAuditBtn.innerHTML = `<i data-lucide="loader-2" class="spin"></i> Running Full Audit...`;
    lucide.createIcons();

    for (const item of state.auditChecklist) {
        await runDomainAudit(item.domain, item.query);
    }

    elements.runFullAuditBtn.disabled = false;
    elements.runFullAuditBtn.innerHTML = `<i data-lucide="check"></i> Audit Complete`;
    setTimeout(() => {
        elements.runFullAuditBtn.innerHTML = `<i data-lucide="play"></i> Run Full Audit`;
        lucide.createIcons();
    }, 3000);
});

// Chat & Query Assistant
function setupChat() {
    elements.sendQueryBtn.addEventListener('click', executeUserQuery);
    elements.queryInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            executeUserQuery();
        }
    });

    document.querySelectorAll('.chip').forEach(chip => {
        chip.addEventListener('click', () => {
            const query = chip.getAttribute('data-query');
            elements.queryInput.value = query;
            executeUserQuery();
        });
    });
}

async function executeUserQuery() {
    const query = elements.queryInput.value.trim();
    if (!query || state.isQuerying) return;

    state.isQuerying = true;
    appendMessage('user', query);
    elements.queryInput.value = '';

    const loadingMsgId = appendMessage('system', 'Analyzing hierarchical nodes with AutoMergingRetriever...');

    try {
        const res = await fetch('/api/query', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query })
        });
        const data = await res.json();
        
        updateMessage(loadingMsgId, data.response);
        updateCitations(data.sources);
    } catch (err) {
        updateMessage(loadingMsgId, '❌ Error performing query: ' + err.message);
    } finally {
        state.isQuerying = false;
    }
}

function appendMessage(role, text) {
    const msgId = 'msg-' + Date.now();
    const isUser = role === 'user';
    
    const div = document.createElement('div');
    div.className = `message ${isUser ? 'user-msg' : 'system-msg'}`;
    div.id = msgId;
    div.innerHTML = `
        <div class="msg-avatar">
            <i data-lucide="${isUser ? 'user' : 'shield-check'}"></i>
        </div>
        <div class="msg-body markdown-content">
            ${isUser ? `<p>${escapeHtml(text)}</p>` : marked.parse(text)}
        </div>
    `;

    elements.chatMessages.appendChild(div);
    elements.chatMessages.scrollTop = elements.chatMessages.scrollHeight;
    lucide.createIcons();
    return msgId;
}

function updateMessage(msgId, text) {
    const msg = document.getElementById(msgId);
    if (msg) {
        const body = msg.querySelector('.msg-body');
        body.innerHTML = marked.parse(text);
        elements.chatMessages.scrollTop = elements.chatMessages.scrollHeight;
    }
}

function updateCitations(sources) {
    if (!sources || sources.length === 0) {
        elements.citationContainer.innerHTML = `
            <div class="empty-state">
                <i data-lucide="check-circle-2"></i>
                <p>No direct source chunks retrieved.</p>
            </div>
        `;
        lucide.createIcons();
        return;
    }

    elements.citationContainer.innerHTML = sources.map((s, idx) => `
        <div class="source-item">
            <div class="source-meta">
                <span>📄 ${escapeHtml(s.file_name)}</span>
                <span>Page ${s.page_label || 'N/A'}</span>
            </div>
            <div class="source-preview">${escapeHtml(s.preview)}</div>
        </div>
    `).join('');

    lucide.createIcons();
}

// Modal handling
function setupModal() {
    elements.modalCloseBtn.addEventListener('click', () => {
        elements.auditModal.classList.remove('active');
    });

    elements.auditModal.addEventListener('click', (e) => {
        if (e.target === elements.auditModal) {
            elements.auditModal.classList.remove('active');
        }
    });
}

function openAuditModal(domain) {
    const result = state.auditResults[domain];
    if (!result) return;

    elements.modalDomainTitle.textContent = domain;
    elements.modalDomainBadge.textContent = getRiskLabel(result.finding);
    elements.modalFindingText.innerHTML = marked.parse(result.finding);

    if (result.sources && result.sources.length > 0) {
        elements.modalSourcesList.innerHTML = result.sources.map(s => `
            <div class="source-item" style="margin-bottom: 8px;">
                <div class="source-meta">
                    <span>📄 ${escapeHtml(s.file_name)}</span>
                    <span>Page ${s.page_label || 'N/A'}</span>
                </div>
                <div class="source-preview">${escapeHtml(s.preview)}</div>
            </div>
        `).join('');
    } else {
        elements.modalSourcesList.innerHTML = `<p class="text-dim">No raw source chunks attached.</p>`;
    }

    elements.auditModal.classList.add('active');
    lucide.createIcons();
}

// File Upload
function setupFileUpload() {
    elements.browseBtn.addEventListener('click', () => elements.fileUploadInput.click());
    
    elements.fileUploadInput.addEventListener('change', (e) => {
        handleFiles(e.target.files);
    });

    elements.pdfDropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        elements.pdfDropzone.classList.add('dragover');
    });

    elements.pdfDropzone.addEventListener('dragleave', () => {
        elements.pdfDropzone.classList.remove('dragover');
    });

    elements.pdfDropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        elements.pdfDropzone.classList.remove('dragover');
        handleFiles(e.dataTransfer.files);
    });

    elements.reindexBtn.addEventListener('click', async () => {
        elements.reindexBtn.disabled = true;
        elements.reindexBtn.innerHTML = `<i data-lucide="loader-2" class="spin"></i> Rebuilding...`;
        lucide.createIcons();

        try {
            const res = await fetch('/api/reindex', { method: 'POST' });
            const data = await res.json();
            alert('Index rebuild complete!');
            await fetchStatus();
        } catch (e) {
            alert('Reindex failed: ' + e.message);
        } finally {
            elements.reindexBtn.disabled = false;
            elements.reindexBtn.innerHTML = `<i data-lucide="refresh-cw"></i> Rebuild Index`;
            lucide.createIcons();
        }
    });
}

async function handleFiles(files) {
    if (!files || files.length === 0) return;

    const formData = new FormData();
    for (let i = 0; i < files.length; i++) {
        formData.append('files', files[i]);
    }

    elements.uploadStatus.innerHTML = `<span style="color: var(--accent-cyan);"><i data-lucide="loader-2" class="spin"></i> Uploading & parsing PDFs...</span>`;
    lucide.createIcons();

    try {
        const res = await fetch('/api/upload', {
            method: 'POST',
            body: formData
        });
        const data = await res.json();
        elements.uploadStatus.innerHTML = `<span style="color: var(--accent-emerald);">✅ Successfully uploaded ${data.uploaded.length} file(s)!</span>`;
        await fetchDocuments();
        await fetchStatus();
    } catch (e) {
        elements.uploadStatus.innerHTML = `<span style="color: var(--accent-rose);">❌ Upload error: ${e.message}</span>`;
    }
}

// Report Actions
function setupReportActions() {
    elements.copyReportBtn.addEventListener('click', () => {
        const text = elements.reportMarkdownView.innerText;
        navigator.clipboard.writeText(text);
        alert('Report copied to clipboard!');
    });

    elements.printReportBtn.addEventListener('click', () => {
        window.print();
    });
}

async function loadReport() {
    try {
        const res = await fetch('/api/report');
        const data = await res.json();
        if (data.markdown) {
            elements.reportMarkdownView.innerHTML = marked.parse(data.markdown);
        }
    } catch (e) {
        console.error('Failed to load report:', e);
    }
}

function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}
