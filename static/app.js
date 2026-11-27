// App State
const state = {
    auditChecklist: [],
    auditResults: {},
    documents: [],
    isAuditing: false,
    isQuerying: false,
    reportMarkdown: null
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
    statNodesCount: document.getElementById('stat-nodes-count'),
    metaEmbedModel: document.getElementById('meta-embed-model'),
    metaLlmModel: document.getElementById('meta-llm-model'),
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

// Fetch JSON and throw a readable error on non-2xx responses (e.g. FastAPI's {detail})
async function fetchJSON(url, options) {
    const res = await fetch(url, options);
    let data = null;
    try { data = await res.json(); } catch (_) { /* non-JSON body */ }
    if (!res.ok) {
        throw new Error((data && data.detail) || `Request failed (${res.status})`);
    }
    return data;
}

// Render model output as Markdown, sanitised: answers can quote text from uploaded PDFs
function renderMarkdown(text) {
    const html = marked.parse(text || '');
    return window.DOMPurify ? DOMPurify.sanitize(html) : escapeHtml(text || '');
}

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
    elements.refreshStatusBtn.addEventListener('click', loadInitialData);
    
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
        const data = await fetchJSON('/api/status');
        const pages = data.pages_count != null ? ` (${data.pages_count} Pages)` : '';
        elements.statDocsCount.textContent = `${data.documents_count} PDFs${pages}`;
        elements.statNodesCount.textContent = data.nodes_count != null
            ? `${data.nodes_count} Nodes (${data.leaf_nodes_count} Leaf)`
            : (data.indexed ? 'Index not loaded' : 'Not indexed yet');
        elements.metaEmbedModel.textContent = data.embedding_model;
        elements.metaLlmModel.textContent = data.llm_model;
    } catch (e) {
        console.error('Status fetch failed:', e);
    }
}

async function fetchDocuments() {
    try {
        const docs = await fetchJSON('/api/documents');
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
                    <span>${escapeHtml(doc.name)}</span>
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
        const checklist = await fetchJSON('/api/audit-checklist');
        state.auditChecklist = checklist;
        renderAuditCards(checklist);
    } catch (e) {
        console.error('Checklist error:', e);
    }
}

function renderAuditCards(checklist) {
    elements.auditCardsContainer.innerHTML = checklist.map((item, idx) => {
        const result = state.auditResults[item.domain];
        const riskClass = getRiskClass(result);
        const riskLabel = getRiskLabel(result);
        const domainAttr = escapeHtml(item.domain);

        return `
            <div class="audit-card" data-domain="${domainAttr}">
                <div class="audit-card-top">
                    <h4 class="audit-domain-title">${domainAttr}</h4>
                    <span class="risk-badge ${riskClass}">${riskLabel}</span>
                </div>
                <div class="audit-preview">
                    ${result ? renderMarkdown(result.finding.slice(0, 240) + '...') : '<p class="text-dim">Audit check pending. Click "Audit Domain" or "Run Full Audit".</p>'}
                </div>
                <div class="audit-card-actions">
                    <span class="sources-count-badge">
                        <i data-lucide="bookmark"></i> ${result?.sources?.length || 0} Evidence Chunks
                    </span>
                    <div style="display: flex; gap: 8px;">
                        ${result ? `<button class="btn btn-sm btn-outline view-details-btn" data-domain="${domainAttr}">Inspect</button>` : ''}
                        <button class="btn btn-sm btn-primary run-domain-btn" data-domain="${domainAttr}" data-query="${escapeHtml(item.query)}">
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

// The backend reads the risk level from the "Risk Assessment" section (result.risk_level)
function getRiskClass(result) {
    if (!result) return 'pending';
    return result.risk_level ? result.risk_level.toLowerCase() : 'pending';
}

function getRiskLabel(result) {
    if (!result) return 'PENDING';
    return result.risk_level ? `${result.risk_level} RISK` : 'EVALUATED';
}

// Run Domain Audit
async function runDomainAudit(domain, query, btnElement) {
    if (btnElement) {
        btnElement.disabled = true;
        btnElement.innerHTML = `<i data-lucide="loader-2" class="spin"></i> Auditing...`;
        lucide.createIcons();
    }

    try {
        const data = await fetchJSON('/api/audit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ domain, query })
        });
        state.auditResults[domain] = data;
        renderAuditCards(state.auditChecklist);
        updateCitations(data.sources);
        return true;
    } catch (err) {
        alert(`Failed to audit ${domain}: ` + err.message);
        // Re-render so the clicked button loses its "Auditing..." spinner
        renderAuditCards(state.auditChecklist);
        return false;
    }
}

// Full Audit Run
elements.runFullAuditBtn.addEventListener('click', async () => {
    if (state.isAuditing) return;
    state.isAuditing = true;
    elements.runFullAuditBtn.disabled = true;
    elements.runFullAuditBtn.innerHTML = `<i data-lucide="loader-2" class="spin"></i> Running Full Audit...`;
    lucide.createIcons();

    // Stop at the first failure instead of showing one alert per domain
    let ok = true;
    for (const item of state.auditChecklist) {
        ok = await runDomainAudit(item.domain, item.query);
        if (!ok) break;
    }

    state.isAuditing = false;
    elements.runFullAuditBtn.disabled = false;
    elements.runFullAuditBtn.innerHTML = ok
        ? `<i data-lucide="check"></i> Audit Complete`
        : `<i data-lucide="x"></i> Audit Stopped`;
    lucide.createIcons();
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
        const data = await fetchJSON('/api/query', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query })
        });
        
        updateMessage(loadingMsgId, data.response);
        updateCitations(data.sources);
    } catch (err) {
        updateMessage(loadingMsgId, '❌ Error performing query: ' + err.message);
    } finally {
        state.isQuerying = false;
    }
}

let messageCounter = 0;

function appendMessage(role, text) {
    // A counter, not Date.now(): the user message and the loading reply are created in
    // the same millisecond, and a shared id made the answer overwrite the question.
    const msgId = 'msg-' + (++messageCounter);
    const isUser = role === 'user';
    
    const div = document.createElement('div');
    div.className = `message ${isUser ? 'user-msg' : 'system-msg'}`;
    div.id = msgId;
    div.innerHTML = `
        <div class="msg-avatar">
            <i data-lucide="${isUser ? 'user' : 'shield-check'}"></i>
        </div>
        <div class="msg-body markdown-content">
            ${isUser ? `<p>${escapeHtml(text)}</p>` : renderMarkdown(text)}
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
        body.innerHTML = renderMarkdown(text);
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
                <span>Page ${escapeHtml(String(s.page_label || 'N/A'))}</span>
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
    elements.modalDomainBadge.textContent = getRiskLabel(result);
    elements.modalFindingText.innerHTML = renderMarkdown(result.finding);

    if (result.sources && result.sources.length > 0) {
        elements.modalSourcesList.innerHTML = result.sources.map(s => `
            <div class="source-item" style="margin-bottom: 8px;">
                <div class="source-meta">
                    <span>📄 ${escapeHtml(s.file_name)}</span>
                    <span>Page ${escapeHtml(String(s.page_label || 'N/A'))}</span>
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
            await fetchJSON('/api/reindex', { method: 'POST' });
            // Old findings came from the previous index
            state.auditResults = {};
            renderAuditCards(state.auditChecklist);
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
        const data = await fetchJSON('/api/upload', {
            method: 'POST',
            body: formData
        });
        const skipped = data.rejected.length
            ? ` Skipped ${data.rejected.length} non-PDF file(s).` : '';
        elements.uploadStatus.innerHTML = `<span style="color: var(--accent-emerald);">✅ Uploaded ${data.uploaded.length} file(s).${skipped} Click "Rebuild Index" to make them searchable.</span>`;
        await fetchDocuments();
        await fetchStatus();
    } catch (e) {
        elements.uploadStatus.innerHTML = `<span style="color: var(--accent-rose);">❌ Upload error: ${escapeHtml(e.message)}</span>`;
    }
}

// Report Actions
function setupReportActions() {
    elements.copyReportBtn.addEventListener('click', () => {
        if (!state.reportMarkdown) {
            alert('No report to copy yet.');
            return;
        }
        navigator.clipboard.writeText(state.reportMarkdown)
            .then(() => alert('Report copied to clipboard!'))
            .catch(err => alert('Copy failed: ' + err.message));
    });

    elements.printReportBtn.addEventListener('click', () => {
        window.print();
    });
}

async function loadReport() {
    try {
        const data = await fetchJSON('/api/report');
        if (data.markdown) {
            state.reportMarkdown = data.markdown;
            elements.reportMarkdownView.innerHTML = renderMarkdown(data.markdown);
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
