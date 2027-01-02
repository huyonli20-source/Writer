/**
 * ============================================================================
 * NOVELFORGE MOBILE — GOOGLE DRIVE SYNC (APPS SCRIPT BRIDGE)
 * ============================================================================
 *
 * HƯỚNG DẪN CÀI ĐẶT & TRIỂN KHAI (5 BƯỚC):
 *
 * 1. Mở https://script.google.com → bấm "New project" (Dự án mới).
 * 2. Dán toàn bộ mã nguồn file này vào Code.gs → nhấn Ctrl+S (Cmd+S) để lưu.
 * 3. Vào biểu tượng bánh răng "Project Settings" → kéo xuống mục
 *    "Script Properties" → bấm "Add script property" và thêm:
 *      - BRIDGE_SECRET     (BẮT BUỘC): Chuỗi bí mật ngẫu nhiên dài (vd: >= 24 ký tự)
 *      - ROOT_FOLDER_ID    (Tùy chọn): ID thư mục Google Drive chứa file đề cương / luật
 *                                       (lấy phần sau /folders/ trên URL Google Drive)
 *      - BACKUP_FOLDER_ID  (Tùy chọn): ID thư mục lưu bản sao lưu JSON
 *                                       (nếu bỏ trống sẽ dùng ROOT_FOLDER_ID hoặc tự tạo NovelForge_Backups)
 * 4. Bấm "Deploy" → "New deployment":
 *      - Select type: "Web app"
 *      - Execute as: "Me" (chính tài khoản Google của bạn)
 *      - Who has access: "Anyone" (bảo vệ bằng BRIDGE_SECRET ở tầng script)
 *      - Bấm "Deploy", cấp quyền đọc/ghi Drive & Google Docs khi được hỏi.
 * 5. Sao chép URL Web App có dạng:
 *      https://script.google.com/macros/s/AKfycb.../exec
 *    Dán URL này + BRIDGE_SECRET vào:
 *      - NovelForge Mobile → Cài đặt → Storage & Sync → Google Drive Sync
 *      - HOẶC biến môi trường Cloudflare Pages (DRIVE_BRIDGE_URL, DRIVE_BRIDGE_SECRET)
 *
 * CÁC ACTION HỖ TRỢ:
 *   - action=ping               (Kiểm tra kết nối nhanh qua GET)
 *   - action=list_files         (Liệt kê Google Docs & file .md/.txt)
 *   - action=read_doc_markdown  (Đọc nguyên bản .md/.txt hoặc chuyển Google Docs sang Markdown)
 *   - action=save_backup        (Lưu file sao lưu JSON/Markdown lên Google Drive)
 *
 * LƯU Ý KHI CẬP NHẬT CODE:
 *   Mỗi khi sửa Code.gs, hãy vào Deploy → Manage deployments → Edit → New version → Deploy
 *   để URL /exec hiện tại áp dụng phiên bản mới.
 */

var MAX_LIST_RESULTS = 300;
var DEFAULT_BACKUP_FOLDER_NAME = 'NovelForge_Backups';

/**
 * Lấy Script Property đã trim khoảng trắng.
 */
function getProp_(key) {
  var value = PropertiesService.getScriptProperties().getProperty(key);
  return value ? String(value).trim() : '';
}

/**
 * So sánh chuỗi constant-time để hạn chế timing attack khi kiểm tra BRIDGE_SECRET.
 */
function verifySecret_(provided) {
  var expected = getProp_('BRIDGE_SECRET');
  if (!expected) {
    return {
      ok: false,
      error: 'BRIDGE_SECRET is not configured in Apps Script Project Properties.',
    };
  }
  var candidate = provided ? String(provided).trim() : '';
  var maxLen = Math.max(expected.length, candidate.length);
  var diff = expected.length ^ candidate.length;
  for (var i = 0; i < maxLen; i++) {
    var a = i < expected.length ? expected.charCodeAt(i) : 0;
    var b = i < candidate.length ? candidate.charCodeAt(i) : 0;
    diff |= a ^ b;
  }
  if (diff !== 0) {
    return { ok: false, error: 'Unauthorized: invalid BRIDGE_SECRET.' };
  }
  return { ok: true };
}

/**
 * Đóng gói phản hồi JSON chuẩn ContentService.
 */
function jsonOut_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON,
  );
}

/**
 * Chuyển doGet cho mục đích kiểm tra nhanh hoặc proxy GET.
 */
function doGet(e) {
  try {
    var params = (e && e.parameter) || {};
    var secretCheck = verifySecret_(params.secret || '');
    if (!secretCheck.ok) {
      return jsonOut_({ ok: false, code: 'UNAUTHORIZED', error: secretCheck.error });
    }
    var action = String(params.action || 'ping').trim();
    if (action === 'ping') {
      return jsonOut_({
        ok: true,
        action: 'ping',
        service: 'novelforge-apps-script-bridge',
        hasRootFolder: Boolean(getProp_('ROOT_FOLDER_ID')),
        hasBackupFolder: Boolean(getProp_('BACKUP_FOLDER_ID')),
        timestamp: new Date().toISOString(),
      });
    }
    return dispatchAction_(action, params);
  } catch (err) {
    return jsonOut_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

/**
 * Cổng chính cho Cloudflare Pages Function /api/drive-sync (POST JSON).
 */
function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var params;
    try {
      params = JSON.parse(raw);
    } catch (parseErr) {
      return jsonOut_({ ok: false, error: 'Invalid JSON request body.' });
    }

    var secretCheck = verifySecret_(params.secret || '');
    if (!secretCheck.ok) {
      return jsonOut_({ ok: false, code: 'UNAUTHORIZED', error: secretCheck.error });
    }

    var action = String(params.action || '').trim();
    return dispatchAction_(action, params);
  } catch (err) {
    return jsonOut_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function dispatchAction_(action, params) {
  if (action === 'ping') {
    return jsonOut_({
      ok: true,
      action: 'ping',
      service: 'novelforge-apps-script-bridge',
      hasRootFolder: Boolean(getProp_('ROOT_FOLDER_ID')),
      hasBackupFolder: Boolean(getProp_('BACKUP_FOLDER_ID')),
      timestamp: new Date().toISOString(),
    });
  }
  if (action === 'list_files') {
    return handleListFiles_(params);
  }
  if (action === 'read_doc_markdown') {
    return handleReadDocMarkdown_(params);
  }
  if (action === 'read_batch_markdown') {
    return handleReadBatchMarkdown_(params);
  }
  if (action === 'save_backup') {
    return handleSaveBackup_(params);
  }
  return jsonOut_({
    ok: false,
    error:
      'Unsupported action "' +
      action +
      '". Supported actions: ping, list_files, read_doc_markdown, read_batch_markdown, save_backup.',
  });
}

/**
 * Tự động phân loại tên file theo quy ước Story Bible NovelForge.
 * Trả về { docType: 'rule_doc' | 'arc_outline' | 'codex_01' | 'other', suggestedKey: string | null }
 */
function classifyDriveDoc_(name) {
  var raw = String(name || '').trim();
  var lower = raw.toLowerCase();

  var chapterMatch = raw.match(/^(?:ch[uư][oơ]ng|ch\.?|chapter)\s*0*(\d+)\b/i);
  if (chapterMatch) {
    return { docType: 'chapter', suggestedKey: 'CH_' + chapterMatch[1] };
  }
  if (/^00a[\s._-]/i.test(raw) || lower.indexOf('00a') === 0) {
    return { docType: 'rule_doc', suggestedKey: '00a' };
  }
  if (/^00b[\s._-]/i.test(raw) || lower.indexOf('00b') === 0) {
    return { docType: 'rule_doc', suggestedKey: '00b' };
  }
  if (/^00c[\s._-]/i.test(raw) || lower.indexOf('00c') === 0) {
    return { docType: 'rule_doc', suggestedKey: '00c' };
  }
  if (/^00d[\s._-]/i.test(raw) || lower.indexOf('00d') === 0) {
    return { docType: 'rule_doc', suggestedKey: '00d' };
  }
  var toneMatch = raw.match(/(?:t[oô]ng|tone)[\s._-]*([1-4])/i);
  if (toneMatch) {
    return { docType: 'rule_doc', suggestedKey: 'tone_' + toneMatch[1] };
  }
  if (/skill[\s._-]*outline[\s._-]*audit|soi[\s._-]*d[aà]n[\s._-]*[yý]|^(?:b[uư][oớ]c|step)[\s._-]*2\b/i.test(raw)) {
    return { docType: 'rule_doc', suggestedKey: 'skill_outline_audit' };
  }
  if (/skill[\s._-]*outline|l[aậ]p[\s._-]*d[aà]n[\s._-]*[yý]|^(?:b[uư][oớ]c|step)[\s._-]*1\b/i.test(raw)) {
    return { docType: 'rule_doc', suggestedKey: 'skill_outline' };
  }
  if (/skill[\s._-]*draft|vi[eế]t[\s._-]*nh[aá]p|vi[eế]t[\s._-]*b[aả]n[\s._-]*th[aả]o|^(?:b[uư][oớ]c|step)[\s._-]*3\b/i.test(raw)) {
    return { docType: 'rule_doc', suggestedKey: 'skill_draft' };
  }
  if (/skill[\s._-]*logic|soi[\s._-]*logic|^(?:b[uư][oớ]c|step)[\s._-]*4\b/i.test(raw)) {
    return { docType: 'rule_doc', suggestedKey: 'skill_logic' };
  }
  if (/skill[\s._-]*style|soi[\s._-]*v[aă]n|^(?:b[uư][oớ]c|step)[\s._-]*5\b/i.test(raw)) {
    return { docType: 'rule_doc', suggestedKey: 'skill_style' };
  }
  if (/skill[\s._-]*lockin|kh[oó]a[\s._-]*s[oổ]|^(?:b[uư][oớ]c|step)[\s._-]*7\b/i.test(raw)) {
    return { docType: 'rule_doc', suggestedKey: 'skill_lockin' };
  }
  if (/skill[\s._-]*evolve|ti[eế]n[\s._-]*h[oó]a/i.test(raw)) {
    return { docType: 'rule_doc', suggestedKey: 'skill_evolve' };
  }
  if (/skill[\s._-]*workflow|b[aả]o[\s._-]*tr[iì][\s._-]*workflow|ki[eể]m[\s._-]*to[aá]n[\s._-]*workflow/i.test(raw)) {
    return { docType: 'rule_doc', suggestedKey: 'skill_workflow_audit' };
  }
  if (/skill[\s._-]*canon|b[aả]o[\s._-]*tr[iì][\s._-]*canon|th[uự]c[\s._-]*thi[\s._-]*va[\s._-]*b[aả]o[\s._-]*tr[iì]/i.test(raw)) {
    return { docType: 'rule_doc', suggestedKey: 'skill_canon_maint' };
  }
  if (/skill[\s._-]*story[\s._-]*bible|ki[eế]n[\s._-]*tr[uú]c[\s._-]*s[uư]|story[\s._-]*bible/i.test(raw)) {
    return { docType: 'rule_doc', suggestedKey: 'skill_story_bible' };
  }
  if (/^01[\s._-]/i.test(raw)) {
    return { docType: 'codex_01', suggestedKey: '01.' };
  }
  var arcMatch = raw.match(/^(\d{2,3}(?:\.\d+[a-z]?)?\.?)[\s._-]/i);
  if (arcMatch) {
    var code = arcMatch[1];
    var leadNum = parseInt(code.split('.')[0], 10);
    if (!isNaN(leadNum) && ((leadNum >= 3 && leadNum <= 99) || leadNum === 100)) {
      if (/^\d{2,3}$/.test(code)) code = code + '.';
      return { docType: 'arc_outline', suggestedKey: code };
    }
  }
  return { docType: 'other', suggestedKey: null };
}

function isSupportedTextOrDocFile_(file) {
  var mime = file.getMimeType();
  var name = (file.getName() || '').toLowerCase();
  if (mime === MimeType.GOOGLE_DOCS) return true;
  if (mime === 'text/markdown' || mime === 'text/x-markdown' || mime === 'text/plain') return true;
  if (name.endsWith('.md') || name.endsWith('.markdown') || name.endsWith('.txt')) return true;
  return false;
}

/**
 * action=list_files
 * Trả về danh sách Google Docs & file .md/.markdown/.txt mới cập nhật nhất.
 */
function handleListFiles_(params) {
  var folderId = (params.folderId ? String(params.folderId).trim() : '') || getProp_('ROOT_FOLDER_ID');
  var query = params.query ? String(params.query).trim().toLowerCase() : '';
  var filesIter;

  if (folderId) {
    var folder = DriveApp.getFolderById(folderId);
    filesIter = folder.getFiles();
  } else {
    var search =
      "trashed = false and (mimeType = 'application/vnd.google-apps.document' or mimeType = 'text/markdown' or mimeType = 'text/plain' or name contains '.md')";
    filesIter = DriveApp.searchFiles(search);
  }

  var items = [];
  while (filesIter.hasNext() && items.length < MAX_LIST_RESULTS * 2) {
    var file = filesIter.next();
    if (file.isTrashed()) continue;
    if (!isSupportedTextOrDocFile_(file)) continue;

    var name = file.getName();
    if (query && name.toLowerCase().indexOf(query) === -1) continue;

    var mimeType = file.getMimeType();
    var cls = classifyDriveDoc_(name);
    items.push({
      id: file.getId(),
      name: name,
      mimeType: mimeType,
      isGoogleDoc: mimeType === MimeType.GOOGLE_DOCS,
      docType: cls.docType,
      suggestedKey: cls.suggestedKey,
      updatedAt: file.getLastUpdated().toISOString(),
      size: file.getSize(),
      url: file.getUrl(),
    });
  }

  items.sort(function (a, b) {
    return a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0;
  });

  if (items.length > MAX_LIST_RESULTS) {
    items = items.slice(0, MAX_LIST_RESULTS);
  }

  return jsonOut_({
    ok: true,
    action: 'list_files',
    folderId: folderId || null,
    count: items.length,
    files: items,
  });
}

function readSingleDocPayload_(fileId) {
  var file = DriveApp.getFileById(fileId);
  var mimeType = file.getMimeType();
  var markdown = '';

  if (mimeType === MimeType.GOOGLE_DOCS) {
    var doc = DocumentApp.openById(fileId);
    markdown = convertDocBodyToMarkdown_(doc.getBody());
  } else {
    markdown = file.getBlob().getDataAsString('UTF-8');
  }

  var cls = classifyDriveDoc_(file.getName());
  return {
    fileId: file.getId(),
    name: file.getName(),
    mimeType: mimeType,
    isGoogleDoc: mimeType === MimeType.GOOGLE_DOCS,
    docType: cls.docType,
    suggestedKey: cls.suggestedKey,
    updatedAt: file.getLastUpdated().toISOString(),
    markdown: markdown,
  };
}

/**
 * action=read_doc_markdown
 * - Google Docs: chuyển đổi Headings (H1-H6), List Items, Tables, Horizontal Rule sang Markdown.
 * - File .md / .markdown / .txt: đọc nguyên bản UTF-8.
 */
function handleReadDocMarkdown_(params) {
  var fileId = params.fileId ? String(params.fileId).trim() : '';
  if (!fileId) {
    return jsonOut_({ ok: false, error: 'Missing required parameter: fileId.' });
  }

  var docPayload = readSingleDocPayload_(fileId);
  docPayload.ok = true;
  docPayload.action = 'read_doc_markdown';
  return jsonOut_(docPayload);
}

/**
 * action=read_batch_markdown
 * Đọc nhiều tệp Google Docs / .md cùng lúc (tối đa 20 tệp mỗi lượt).
 */
function handleReadBatchMarkdown_(params) {
  var ids = params.fileIds;
  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    return jsonOut_({ ok: false, error: 'Missing required parameter: fileIds (non-empty array).' });
  }
  if (ids.length > 20) {
    ids = ids.slice(0, 20);
  }

  var docs = [];
  var errors = [];
  for (var i = 0; i < ids.length; i++) {
    var id = String(ids[i] || '').trim();
    if (!id) continue;
    try {
      docs.push(readSingleDocPayload_(id));
    } catch (err) {
      errors.push({ fileId: id, error: err && err.message ? err.message : String(err) });
    }
  }

  return jsonOut_({
    ok: true,
    action: 'read_batch_markdown',
    count: docs.length,
    docs: docs,
    errors: errors,
  });
}

/**
 * Render Google Docs Text element keeping bold runs wrapped in **...**,
 * keeping leading/trailing whitespace outside markers and coalescing adjacent bold runs.
 */
function renderTextWithBold_(textElement) {
  if (!textElement) return '';
  var raw = textElement.getText();
  if (!raw) return '';

  var indices = textElement.getTextAttributeIndices();
  if (!indices || indices.length === 0) {
    return raw;
  }

  // Build coalesced runs so adjacent bold segments never produce ****
  var runs = [];
  for (var i = 0; i < indices.length; i++) {
    var start = indices[i];
    var end = i + 1 < indices.length ? indices[i + 1] : raw.length;
    if (start >= raw.length || start >= end) continue;
    var isBold = Boolean(textElement.isBold(start));
    if (runs.length > 0 && runs[runs.length - 1].bold === isBold) {
      runs[runs.length - 1].end = end;
    } else {
      runs.push({ start: start, end: end, bold: isBold });
    }
  }

  var out = '';
  for (var r = 0; r < runs.length; r++) {
    var run = runs[r];
    var seg = raw.slice(run.start, run.end);
    if (!run.bold || !seg.trim()) {
      out += seg;
      continue;
    }
    var lead = (seg.match(/^\s*/) || [''])[0];
    var trail = (seg.match(/\s*$/) || [''])[0];
    var core = seg.slice(lead.length, seg.length - trail.length);
    if (core) {
      out += lead + '**' + core + '**' + trail;
    } else {
      out += seg;
    }
  }
  return out;
}

function convertDocBodyToMarkdown_(body) {
  var numChildren = body.getNumChildren();
  var blocks = [];

  for (var i = 0; i < numChildren; i++) {
    var child = body.getChild(i);
    var type = child.getType();

    if (type === DocumentApp.ElementType.PARAGRAPH) {
      var p = child.asParagraph();
      var text = p.getText();
      if (!text || !text.trim()) {
        blocks.push('');
        continue;
      }
      var heading = p.getHeading();
      if (heading === DocumentApp.ParagraphHeading.TITLE) {
        blocks.push('# ' + text.trim());
      } else if (heading === DocumentApp.ParagraphHeading.SUBTITLE) {
        blocks.push('## ' + text.trim());
      } else if (heading === DocumentApp.ParagraphHeading.HEADING1) {
        blocks.push('# ' + text.trim());
      } else if (heading === DocumentApp.ParagraphHeading.HEADING2) {
        blocks.push('## ' + text.trim());
      } else if (heading === DocumentApp.ParagraphHeading.HEADING3) {
        blocks.push('### ' + text.trim());
      } else if (heading === DocumentApp.ParagraphHeading.HEADING4) {
        blocks.push('#### ' + text.trim());
      } else if (heading === DocumentApp.ParagraphHeading.HEADING5) {
        blocks.push('##### ' + text.trim());
      } else if (heading === DocumentApp.ParagraphHeading.HEADING6) {
        blocks.push('###### ' + text.trim());
      } else {
        blocks.push(renderTextWithBold_(p.editAsText()).replace(/\r/g, ''));
      }
    } else if (type === DocumentApp.ElementType.LIST_ITEM) {
      var item = child.asListItem();
      var itemText = renderTextWithBold_(item.editAsText()).replace(/\r/g, '').trim();
      var nesting = item.getNestingLevel() || 0;
      var indent = '';
      for (var n = 0; n < nesting; n++) {
        indent += '  ';
      }
      var glyph = item.getGlyphType();
      var isOrdered =
        glyph === DocumentApp.GlyphType.NUMBER ||
        glyph === DocumentApp.GlyphType.LATIN_LOWER ||
        glyph === DocumentApp.GlyphType.LATIN_UPPER ||
        glyph === DocumentApp.GlyphType.ROMAN_LOWER ||
        glyph === DocumentApp.GlyphType.ROMAN_UPPER;
      blocks.push(indent + (isOrdered ? '1. ' : '- ') + itemText);
    } else if (type === DocumentApp.ElementType.TABLE) {
      var table = child.asTable();
      var numRows = table.getNumRows();
      var rowsMd = [];
      for (var r = 0; r < numRows; r++) {
        var row = table.getRow(r);
        var numCells = row.getNumCells();
        var cells = [];
        for (var c = 0; c < numCells; c++) {
          var cellText = row
            .getCell(c)
            .getText()
            .replace(/\r?\n+/g, ' ')
            .replace(/\|/g, '\\|')
            .trim();
          cells.push(cellText);
        }
        rowsMd.push('| ' + cells.join(' | ') + ' |');
        if (r === 0) {
          var sep = [];
          for (var s = 0; s < numCells; s++) {
            sep.push(':---');
          }
          rowsMd.push('| ' + sep.join(' | ') + ' |');
        }
      }
      if (rowsMd.length > 0) {
        blocks.push(rowsMd.join('\n'));
      }
    } else if (type === DocumentApp.ElementType.HORIZONTAL_RULE) {
      blocks.push('---');
    }
  }

  return blocks
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function getOrCreateBackupFolder_(folderName) {
  var existing = DriveApp.getFoldersByName(folderName);
  if (existing.hasNext()) {
    return existing.next();
  }
  return DriveApp.createFolder(folderName);
}

/**
 * action=save_backup
 * Lưu bản sao lưu (JSON hoặc Markdown) vào thư mục backup trên Google Drive.
 */
function handleSaveBackup_(params) {
  var filename = params.filename ? String(params.filename).trim() : '';
  var content = typeof params.content === 'string' ? params.content : '';
  if (!filename || !content) {
    return jsonOut_({
      ok: false,
      error: 'Missing required parameters: filename and content.',
    });
  }

  var mimeType = params.mimeType ? String(params.mimeType).trim() : 'application/json';
  var overwrite = params.overwrite === true;
  var explicitFolderId = params.folderId ? String(params.folderId).trim() : '';
  var folderId = explicitFolderId || getProp_('BACKUP_FOLDER_ID') || getProp_('ROOT_FOLDER_ID');
  var folder = folderId
    ? DriveApp.getFolderById(folderId)
    : getOrCreateBackupFolder_(DEFAULT_BACKUP_FOLDER_NAME);

  var savedFile = null;
  if (overwrite) {
    var existingFiles = folder.getFilesByName(filename);
    if (existingFiles.hasNext()) {
      savedFile = existingFiles.next();
      savedFile.setContent(content);
    }
  }

  if (!savedFile) {
    var blob = Utilities.newBlob(content, mimeType, filename);
    savedFile = folder.createFile(blob);
  }

  return jsonOut_({
    ok: true,
    action: 'save_backup',
    fileId: savedFile.getId(),
    name: savedFile.getName(),
    url: savedFile.getUrl(),
    folderId: folder.getId(),
    savedAt: new Date().toISOString(),
  });
}
