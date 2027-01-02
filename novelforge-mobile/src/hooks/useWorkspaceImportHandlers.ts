import { useCallback } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { QuickBanEntry } from '../components/ui/QuickBanModal';
import type { ParsedChapterImportItem } from '../engines/chapterImportParser';
import type { ParsedCodex01Item, ParsedHotProfile01 } from '../engines/codex01Parser';
import type { DriveDocMarkdownResult } from '../engines/driveSyncClient';
import {
  buildSafeWordBoundaryPattern,
  compileStructuredRulesForDoc,
  extractRawLiteralFromPattern,
} from '../engines/ruleDocParser';
import { computeBridgeExcerpt, countWords } from '../engines/tier1Linter';
import { toDeferredBackupSnapshot, type StorageAdapter } from '../storage/StorageAdapter';
import type {
  ArcEra,
  ArcMapMode,
  ArcOutlineRecord,
  BackupSnapshotRecord,
  ChapterRecord,
  CodexEntry,
  DriveBridgeConfig,
  KnowledgeMatrixEntry,
  ProjectRecord,
  RpgStateRecord,
  RuleDocRecord,
  StructuredRuleItem,
} from '../types/database';
import { createUuid } from '../utils/uuid';

export interface UseWorkspaceImportHandlersParams {
  adapterRef: MutableRefObject<StorageAdapter | null>;
  project: ProjectRecord | null;
  activeChapter: ChapterRecord | null;
  chapters: ChapterRecord[];
  ruleDocs: RuleDocRecord[];
  codexEntries: CodexEntry[];
  knowledgeMatrix: KnowledgeMatrixEntry[];
  rpgStates: RpgStateRecord[];
  arcs: ArcOutlineRecord[];
  activeArc: ArcOutlineRecord | null;
  setRuleDocs: Dispatch<SetStateAction<RuleDocRecord[]>>;
  setCodexEntries: Dispatch<SetStateAction<CodexEntry[]>>;
  setKnowledgeMatrix: Dispatch<SetStateAction<KnowledgeMatrixEntry[]>>;
  setRpgStates: Dispatch<SetStateAction<RpgStateRecord[]>>;
  setArcs: Dispatch<SetStateAction<ArcOutlineRecord[]>>;
  setChapters: Dispatch<SetStateAction<ChapterRecord[]>>;
  setBackupSnapshots: Dispatch<SetStateAction<BackupSnapshotRecord[]>>;
  setProject?: Dispatch<SetStateAction<ProjectRecord | null>>;
  setProjects?: Dispatch<SetStateAction<ProjectRecord[]>>;
  showToast: (msg: string) => void;
}

export function useWorkspaceImportHandlers({
  adapterRef,
  project,
  activeChapter,
  chapters,
  ruleDocs,
  codexEntries,
  knowledgeMatrix,
  rpgStates,
  arcs,
  activeArc,
  setRuleDocs,
  setCodexEntries,
  setKnowledgeMatrix,
  setRpgStates,
  setArcs,
  setChapters,
  setBackupSnapshots,
  setProject,
  setProjects,
  showToast,
}: UseWorkspaceImportHandlersParams) {
  const syncDisabledLintTerms = useCallback(
    async (updater: (prev: string[]) => string[]) => {
      if (!project || !adapterRef.current) return;
      const prevTerms = project.settings?.disabledLintTerms ?? [];
      const nextTerms = updater(prevTerms);
      const changed =
        nextTerms.length !== prevTerms.length ||
        nextTerms.some((t, idx) => t !== prevTerms[idx]);
      if (!changed) return;
      const nextProject: ProjectRecord = {
        ...project,
        settings: {
          ...project.settings,
          disabledLintTerms: nextTerms,
        },
      };
      await adapterRef.current.saveProject(nextProject);
      setProject?.(nextProject);
      setProjects?.((prev) => prev.map((p) => (p.id === nextProject.id ? nextProject : p)));
    },
    [adapterRef, project, setProject, setProjects],
  );

  const upsertCustomArrowLine = (
    prevMd: string,
    phrase: string,
    mdLine: string | null,
  ): { nextMd: string; removedCustomLine: boolean } => {
    const escapedPhrase = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const lineRx = new RegExp(`^[-*•●]\\s*["“]${escapedPhrase}["”](?:\\s*(?:->|=>|→).*)?$`, 'i');
    const lines = prevMd.split(/\r?\n/);
    const existingIdx = lines.findIndex((line) => lineRx.test(line.trim()));

    if (mdLine === null) {
      if (existingIdx < 0) return { nextMd: prevMd, removedCustomLine: false };
      lines.splice(existingIdx, 1);
      return {
        nextMd: lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd(),
        removedCustomLine: true,
      };
    }

    if (existingIdx >= 0) {
      lines[existingIdx] = mdLine;
      return { nextMd: lines.join('\n'), removedCustomLine: false };
    }

    if (
      prevMd.includes('### Cụm từ cấm & thay thế tùy chỉnh') ||
      prevMd.includes('### Cụm từ cấm thêm nhanh')
    ) {
      return { nextMd: `${prevMd.trimEnd()}\n${mdLine}`, removedCustomLine: false };
    }
    return {
      nextMd: `${prevMd.trimEnd()}\n\n### Cụm từ cấm & thay thế tùy chỉnh\n${mdLine}`,
      removedCustomLine: false,
    };
  };

  const handleSaveBannedRule = useCallback(
    async (input: {
      existingRuleId?: string;
      phrase: string;
      mode: 'replace' | 'delete' | 'warn_only';
      replacements: string[];
      note?: string;
    }) => {
      if (!project || !adapterRef.current) return;
      const phrase = input.phrase.trim();
      if (!phrase) return;

      const existing00d = ruleDocs.find((d) => d.doc_key === '00d');
      const baseStructured: StructuredRuleItem[] = Array.isArray(existing00d?.structured_json)
        ? [...existing00d.structured_json]
        : existing00d
          ? [...(compileStructuredRulesForDoc('00d', existing00d.content_md) ?? [])]
          : [];

      const phraseLower = phrase.toLowerCase();
      const pattern = buildSafeWordBoundaryPattern(phrase);
      const cleanedReps =
        input.mode === 'delete'
          ? ['']
          : input.mode === 'warn_only'
            ? []
            : Array.from(new Set(input.replacements.map((s) => s.trim()).filter(Boolean)));

      const existingIdx = input.existingRuleId
        ? baseStructured.findIndex((r) => r.id === input.existingRuleId)
        : baseStructured.findIndex(
            (r) =>
              extractRawLiteralFromPattern(r.pattern) === phraseLower ||
              r.label.trim().toLowerCase() === phraseLower,
          );
      const prevRule = existingIdx >= 0 ? baseStructured[existingIdx] : null;
      const nextUserRuleIndex = baseStructured.filter((r) => r.code.startsWith('00d.U')).length + 1;

      const noteText =
        input.note?.trim() ||
        (input.mode === 'delete'
          ? 'Tự động xóa bỏ cụm từ cấm'
          : input.mode === 'warn_only'
            ? prevRule?.note || 'Chỉ cảnh báo (không tự sửa)'
            : `Thay bằng: ${cleanedReps.join(' / ')}`);

      const updatedRule: StructuredRuleItem = prevRule
        ? {
            ...prevRule,
            pattern: prevRule.pattern && extractRawLiteralFromPattern(prevRule.pattern) === phraseLower
              ? prevRule.pattern
              : pattern,
            flags: prevRule.flags || 'giu',
            severity: input.mode === 'warn_only' ? (prevRule.severity ?? 'warning') : 'error',
            replacements: cleanedReps,
            manualOnly: input.mode === 'warn_only' ? true : undefined,
            note: noteText,
          }
        : {
            id: `manual_ban_${createUuid().slice(0, 8)}`,
            code: `00d.U${nextUserRuleIndex}`,
            label: phrase,
            pattern,
            flags: 'giu',
            severity: input.mode === 'warn_only' ? 'warning' : 'error',
            replacements: cleanedReps,
            ...(input.mode === 'warn_only' ? { manualOnly: true } : {}),
            note: noteText,
          };

      const nextStructured =
        existingIdx >= 0
          ? baseStructured.map((r, i) => (i === existingIdx ? updatedRule : r))
          : [...baseStructured, updatedRule];

      const mdLine =
        input.mode === 'delete'
          ? `- "${phrase}" → "" (tự động xóa bỏ)`
          : input.mode === 'warn_only'
            ? `- "${phrase}"`
            : `- "${phrase}" → ${cleanedReps.map((r) => `"${r}"`).join(' / ')}`;

      const prevMd = existing00d?.content_md ?? '# 00d. Danh sách từ cấm';
      const { nextMd } = upsertCustomArrowLine(prevMd, phrase, mdLine);

      const updatedDoc: RuleDocRecord = existing00d
        ? {
            ...existing00d,
            content_md: nextMd,
            structured_json: nextStructured,
            updated_at: new Date().toISOString(),
          }
        : {
            id: createUuid(),
            project_id: project.id,
            doc_key: '00d',
            title: '00d. Danh sách từ cấm',
            content_md: nextMd,
            structured_json: nextStructured,
            updated_at: new Date().toISOString(),
          };

      await adapterRef.current.saveRuleDoc(updatedDoc);
      setRuleDocs((prev) => {
        const idx = prev.findIndex((d) => d.id === updatedDoc.id || d.doc_key === '00d');
        const next =
          idx >= 0 ? prev.map((d, i) => (i === idx ? updatedDoc : d)) : [...prev, updatedDoc];
        return next.sort((a, b) => a.doc_key.localeCompare(b.doc_key));
      });

      await syncDisabledLintTerms((prev) =>
        prev.filter((t) => t.trim().toLowerCase() !== phraseLower),
      );

      showToast(
        input.mode === 'delete'
          ? `Đã lưu “${phrase}” (tự động xóa bỏ) vào 00d.`
          : input.mode === 'warn_only'
            ? `Đã lưu “${phrase}” (chỉ cảnh báo) vào 00d.`
            : `Đã lưu “${phrase}” → “${cleanedReps.join(' / ')}” vào 00d.`,
      );
    },
    [adapterRef, project, ruleDocs, setRuleDocs, showToast, syncDisabledLintTerms],
  );

  const handleDeleteBannedRule = useCallback(
    async (rule: StructuredRuleItem) => {
      if (!project || !adapterRef.current) return;
      const existing00d = ruleDocs.find((d) => d.doc_key === '00d');
      const term = (extractRawLiteralFromPattern(rule.pattern) || rule.label).trim();
      const termLower = term.toLowerCase();

      if (existing00d) {
        const baseStructured: StructuredRuleItem[] = Array.isArray(existing00d.structured_json)
          ? [...existing00d.structured_json]
          : [...(compileStructuredRulesForDoc('00d', existing00d.content_md) ?? [])];
        const nextStructured = baseStructured.filter((r) => r.id !== rule.id);
        const { nextMd, removedCustomLine } = upsertCustomArrowLine(
          existing00d.content_md,
          term,
          null,
        );
        const updatedDoc: RuleDocRecord = {
          ...existing00d,
          content_md: nextMd,
          structured_json: nextStructured,
          updated_at: new Date().toISOString(),
        };
        await adapterRef.current.saveRuleDoc(updatedDoc);
        setRuleDocs((prev) =>
          prev.map((d) => (d.id === updatedDoc.id || d.doc_key === '00d' ? updatedDoc : d)),
        );

        const recompiled = compileStructuredRulesForDoc('00d', nextMd) ?? [];
        const stillInBaseMd = recompiled.some(
          (r) => extractRawLiteralFromPattern(r.pattern) === termLower,
        );
        if (!removedCustomLine || stillInBaseMd) {
          await syncDisabledLintTerms((prev) => {
            if (prev.some((t) => t.trim().toLowerCase() === termLower)) return prev;
            return [...prev, termLower];
          });
          showToast(`Đã tắt “${term}” khỏi quét từ cấm toàn truyện.`);
          return;
        }
      } else if (termLower) {
        await syncDisabledLintTerms((prev) => {
          if (prev.some((t) => t.trim().toLowerCase() === termLower)) return prev;
          return [...prev, termLower];
        });
      }

      showToast(`Đã xóa quy tắc “${term}” khỏi 00d.`);
    },
    [adapterRef, project, ruleDocs, setRuleDocs, showToast, syncDisabledLintTerms],
  );

  const handleQuickAddBannedPhrase = useCallback(
    async (entry: QuickBanEntry) => {
      const phrase = entry.phrase.trim();
      if (!phrase) return;
      const replacements =
        entry.mode === 'delete'
          ? ['']
          : entry.replacement
              .split('/')
              .map((s) => s.trim())
              .filter(Boolean);
      await handleSaveBannedRule({
        phrase,
        mode: entry.mode === 'delete' ? 'delete' : replacements.length > 0 ? 'replace' : 'warn_only',
        replacements,
        note: entry.note,
      });
    },
    [handleSaveBannedRule],
  );

  const handleSeedDefaultSkills = useCallback(
    async (overwrite = false): Promise<number> => {
      if (!project || !adapterRef.current) return 0;
      const { buildDefaultSkillRuleDocs } = await import('../storage/defaultAppSkills');
      const toSave = buildDefaultSkillRuleDocs(project.id, ruleDocs, overwrite);
      if (toSave.length === 0) return 0;
      const nextRules = [...ruleDocs];
      for (const doc of toSave) {
        await adapterRef.current.saveRuleDoc(doc);
        const idx = nextRules.findIndex((d) => d.doc_key === doc.doc_key);
        if (idx >= 0) nextRules[idx] = doc;
        else nextRules.push(doc);
      }
      setRuleDocs(nextRules.sort((a, b) => a.doc_key.localeCompare(b.doc_key)));
      showToast(`Đã nạp ${toSave.length} Skill mẫu vào Tài liệu luật (sửa tự do không cần sửa code).`);
      return toSave.length;
    },
    [adapterRef, project, ruleDocs, setRuleDocs, showToast],
  );

  const handleImportRuleDocFromDrive = useCallback(
    async (doc: RuleDocRecord, sourceName: string) => {
      if (!project || !adapterRef.current) return;
      const { createAtomicBackupSnapshot } = await import('../engines/backupVault');
      const snap = await createAtomicBackupSnapshot(adapterRef.current, {
        projectId: project.id,
        triggerReason: `pre_drive_rule_${doc.doc_key}`,
        chapterNum: activeChapter?.chapter_num ?? project.current_chapter,
        codexEntries,
        knowledgeMatrix,
        rpgStates,
        activeArcOutline: activeArc,
        chapter: activeChapter,
        ruleDocs,
      });
      setBackupSnapshots((prev) => [toDeferredBackupSnapshot(snap), ...prev].slice(0, 20));
      const compiled = compileStructuredRulesForDoc(doc.doc_key, doc.content_md);
      const normalizedDoc: RuleDocRecord = {
        ...doc,
        structured_json: compiled ?? doc.structured_json,
      };
      await adapterRef.current.saveRuleDoc(normalizedDoc);
      setRuleDocs((prev) => {
        const idx = prev.findIndex(
          (d) => d.id === normalizedDoc.id || d.doc_key === normalizedDoc.doc_key,
        );
        const next =
          idx >= 0 ? prev.map((d, i) => (i === idx ? normalizedDoc : d)) : [...prev, normalizedDoc];
        return next.sort((a, b) => a.doc_key.localeCompare(b.doc_key));
      });
      showToast(
        `Đã chụp Vault (pre_drive_rule_${doc.doc_key}) & nạp "${sourceName}" vào ${doc.doc_key.toUpperCase()}.`,
      );
    },
    [
      adapterRef,
      project,
      activeChapter,
      codexEntries,
      knowledgeMatrix,
      rpgStates,
      activeArc,
      ruleDocs,
      setBackupSnapshots,
      setRuleDocs,
      showToast,
    ],
  );

  const handlePushBackupToDrive = useCallback(
    async (config: DriveBridgeConfig) => {
      if (!adapterRef.current || !activeChapter) {
        throw new Error('Workspace chưa sẵn sàng để sao lưu.');
      }
      const dump = await adapterRef.current.exportAll();
      const cleanDump = { ...dump, backup_snapshots: [] };
      const { saveDriveBackup } = await import('../engines/driveSyncClient');
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const filename = `novelforge-backup-ch${activeChapter.chapter_num}-${stamp}.json`;
      const res = await saveDriveBackup(config, {
        filename,
        content: JSON.stringify(cleanDump),
        mimeType: 'application/json',
      });
      showToast(`Đã lưu backup "${res.name}" lên Google Drive.`);
      return { name: res.name, url: res.url };
    },
    [adapterRef, activeChapter, showToast],
  );

  const handleCommitBatchDocs = useCallback(
    async (
      docs: DriveDocMarkdownResult[],
      options?: {
        overwriteArcs?: boolean;
        onProgress?: (done: number, total: number) => void;
      },
    ) => {
      if (!project || !adapterRef.current) {
        throw new Error('Workspace chưa sẵn sàng.');
      }

      const overwriteArcs = options?.overwriteArcs ?? true;
      const total = docs.length;

      const snapshotReason = `pre_drive_batch_ch${activeChapter?.chapter_num ?? project.current_chapter}`;
      const { createAtomicBackupSnapshot } = await import('../engines/backupVault');
      const snap = await createAtomicBackupSnapshot(adapterRef.current, {
        projectId: project.id,
        triggerReason: snapshotReason,
        chapterNum: activeChapter?.chapter_num ?? project.current_chapter,
        codexEntries,
        knowledgeMatrix,
        rpgStates,
        activeArcOutline: activeArc,
        chapter: activeChapter,
        ruleDocs,
      });
      setBackupSnapshots((prev) => [toDeferredBackupSnapshot(snap), ...prev].slice(0, 20));

      const normalizeArcCode = (code: string) =>
        code.trim().toLowerCase().replace(/\.+$/, '');

      const makeArcSlugKey = (fileName: string) => {
        const clean = fileName
          .replace(/\.(md|markdown|txt)$/i, '')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/đ/g, 'd')
          .replace(/Đ/g, 'D')
          .replace(/[^a-zA-Z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .toUpperCase()
          .slice(0, 32);
        return clean ? `ARC_${clean}` : `ARC_${createUuid().slice(0, 6).toUpperCase()}`;
      };

      let updatedRules = 0;
      let updatedArcs = 0;
      const codexDocs: typeof docs = [];
      const chapterDocs: typeof docs = [];
      const nextRules = [...ruleDocs];
      const nextArcs = [...arcs];

      for (let i = 0; i < docs.length; i += 1) {
        const doc = docs[i];
        if (doc.docType === 'rule_doc' && doc.suggestedKey) {
          const docKey = doc.suggestedKey as RuleDocRecord['doc_key'];
          const idx = nextRules.findIndex((r) => r.doc_key === docKey);
          const now = new Date().toISOString();
          const compiled = compileStructuredRulesForDoc(docKey, doc.markdown);
          if (idx >= 0) {
            const updated: RuleDocRecord = {
              ...nextRules[idx],
              content_md: doc.markdown,
              structured_json: compiled ?? nextRules[idx].structured_json,
              updated_at: now,
            };
            await adapterRef.current.saveRuleDoc(updated);
            nextRules[idx] = updated;
          } else {
            const created: RuleDocRecord = {
              id: createUuid(),
              project_id: project.id,
              doc_key: docKey,
              title: doc.name,
              content_md: doc.markdown,
              structured_json: compiled,
              updated_at: now,
            };
            await adapterRef.current.saveRuleDoc(created);
            nextRules.push(created);
          }
          updatedRules += 1;
        } else if (doc.docType === 'arc_outline') {
          const { parseV2ArcMarkdown } = await import('../engines/markdownArcParser');
          const key = (doc.suggestedKey ?? '').trim() || makeArcSlugKey(doc.name);
          const keyNorm = normalizeArcCode(key);
          const existingIdx = nextArcs.findIndex(
            (a) => normalizeArcCode(a.arc_code) === keyNorm,
          );
          if (existingIdx >= 0 && !overwriteArcs) {
            options?.onProgress?.(i + 1, total);
            continue;
          }
          const fallbackMeta =
            existingIdx >= 0
              ? {
                  title: nextArcs[existingIdx].title,
                  arc_code: nextArcs[existingIdx].arc_code,
                  era: nextArcs[existingIdx].era,
                  map_mode: nextArcs[existingIdx].map_mode,
                }
              : {
                  title: doc.name.replace(/\.(md|markdown|txt)$/i, ''),
                  arc_code: key,
                  era: 'Kỷ Nguyên II' as ArcEra,
                  map_mode: 'SAME_MAP' as ArcMapMode,
                };
          const parsed = parseV2ArcMarkdown(doc.markdown, fallbackMeta);
          const savedArc: ArcOutlineRecord =
            existingIdx >= 0
              ? {
                  ...nextArcs[existingIdx],
                  title: parsed.title,
                  arc_code: nextArcs[existingIdx].arc_code,
                  era: parsed.era,
                  map_mode: parsed.map_mode,
                  raw_md: doc.markdown,
                  parsed_sections: parsed.parsed_sections,
                  updated_at: new Date().toISOString(),
                }
              : {
                  id: createUuid(),
                  project_id: project.id,
                  title: parsed.title,
                  arc_code: parsed.arc_code,
                  era: parsed.era,
                  map_mode: parsed.map_mode,
                  status: parsed.fallbackUsed ? 'draft' : 'upcoming',
                  raw_md: doc.markdown,
                  parsed_sections: parsed.parsed_sections,
                  updated_at: new Date().toISOString(),
                };
          await adapterRef.current.saveArcOutline(savedArc);
          if (existingIdx >= 0) nextArcs[existingIdx] = savedArc;
          else nextArcs.push(savedArc);
          updatedArcs += 1;
        } else if (doc.docType === 'codex_01') {
          codexDocs.push(doc);
        } else if (doc.docType === 'chapter') {
          chapterDocs.push(doc);
        }
        options?.onProgress?.(i + 1, total);
      }

      if (updatedRules > 0) setRuleDocs(nextRules);
      if (updatedArcs > 0) setArcs(nextArcs);
      showToast(
        `Đồng bộ xong: ${updatedRules} Luật · ${updatedArcs} Đại cương${chapterDocs.length ? ` · ${chapterDocs.length} tệp Chương` : ''} (đã chụp ${snapshotReason}).`,
      );
      return { updatedRules, updatedArcs, codexDocs, chapterDocs, snapshotReason };
    },
    [
      adapterRef,
      project,
      activeChapter,
      codexEntries,
      knowledgeMatrix,
      rpgStates,
      activeArc,
      ruleDocs,
      arcs,
      setBackupSnapshots,
      setRuleDocs,
      setArcs,
      showToast,
    ],
  );

  const handleImportCodex01Items = useCallback(
    async (
      items: ParsedCodex01Item[],
      sourceName: string,
      parsedProfile?: ParsedHotProfile01,
      options?: { createBackup?: boolean },
    ) => {
      if (!project || !adapterRef.current) return 0;

      if (options?.createBackup) {
        const { createAtomicBackupSnapshot } = await import('../engines/backupVault');
        const snap = await createAtomicBackupSnapshot(adapterRef.current, {
          projectId: project.id,
          triggerReason: `pre_import_01_ch${activeChapter?.chapter_num ?? project.current_chapter}`,
          chapterNum: activeChapter?.chapter_num ?? project.current_chapter,
          codexEntries,
          knowledgeMatrix,
          rpgStates,
          activeArcOutline: activeArc,
          chapter: activeChapter,
          ruleDocs,
        });
        setBackupSnapshots((prev) => [toDeferredBackupSnapshot(snap), ...prev].slice(0, 20));
      }

      const nextCodex = [...codexEntries];
      const now = new Date().toISOString();
      let count = 0;

      for (const it of items) {
        const idx = nextCodex.findIndex((c) => c.code.toUpperCase() === it.code.toUpperCase());
        if (idx >= 0) {
          const prev = nextCodex[idx];
          const updated: CodexEntry = {
            ...prev,
            name: it.name || prev.name,
            category: it.category || prev.category,
            status: it.status || prev.status,
            one_line_index: it.one_line_index || prev.one_line_index,
            public_layer: it.public_layer || prev.public_layer,
            secret_layer: it.secret_layer || prev.secret_layer,
            voice_speech: it.voice_speech || prev.voice_speech,
            current_state: it.current_state || prev.current_state,
            aliases: it.aliases?.length
              ? Array.from(new Set([...prev.aliases, ...it.aliases]))
              : prev.aliases,
            metadata: (() => {
              const prevMeta = (prev.metadata ?? {}) as Record<string, unknown>;
              const nextMeta = (it.metadata ?? {}) as Record<string, unknown>;
              const mergeStrArr = (a: unknown, b: unknown): string[] | undefined => {
                const listA = Array.isArray(a) ? a.map((x) => String(x).trim()).filter(Boolean) : [];
                const listB = Array.isArray(b) ? b.map((x) => String(x).trim()).filter(Boolean) : [];
                const merged = Array.from(new Set([...listA, ...listB]));
                return merged.length > 0 ? merged : undefined;
              };
              const mergedLinked = mergeStrArr(prevMeta.linked_codes, nextMeta.linked_codes);
              const mergedRelations = mergeStrArr(prevMeta.relations, nextMeta.relations);
              return {
                ...prevMeta,
                ...nextMeta,
                ...(mergedLinked ? { linked_codes: mergedLinked } : {}),
                ...(mergedRelations ? { relations: mergedRelations } : {}),
                source: sourceName,
              };
            })(),
            updated_at: now,
          };
          await adapterRef.current.saveCodexEntry(updated);
          nextCodex[idx] = updated;
        } else {
          const category: CodexEntry['category'] =
            it.category ??
            (it.code === 'REL_MATRIX' || it.code.startsWith('REL_')
              ? 'relationship'
              : it.code.startsWith('LOC_')
                ? 'location'
                : it.code.startsWith('ITEM_')
                  ? 'item'
                  : it.code.startsWith('LAW_') || it.code.startsWith('W')
                    ? 'mechanic_law'
                    : it.code.startsWith('F-')
                      ? 'foreshadowing'
                      : it.code.startsWith('FAC_')
                        ? 'faction'
                        : 'character');
          const created: CodexEntry = {
            id: createUuid(),
            project_id: project.id,
            code: it.code,
            category,
            name: it.name || it.code,
            aliases: it.aliases ?? [it.name || it.code],
            status: it.status ?? 'active',
            one_line_index: (it.one_line_index || it.current_state || it.name).slice(0, 115),
            public_layer: it.public_layer || it.current_state || '',
            secret_layer: it.secret_layer || '',
            voice_speech: it.voice_speech || '',
            current_state: it.current_state || '',
            metadata: { ...(it.metadata ?? {}), source: sourceName },
            updated_at: now,
          };
          await adapterRef.current.saveCodexEntry(created);
          nextCodex.unshift(created);
        }
        count += 1;
      }
      if (count > 0) setCodexEntries(nextCodex);

      // Import Mục II RPG stats, skills, currency, and inventory into rpg_state
      if (parsedProfile?.rpgProfile) {
        const rp = parsedProfile.rpgProfile;
        const targetChapter = rp.chapter_num ?? activeChapter?.chapter_num ?? project.current_chapter;
        const existingRpg =
          rpgStates.find((r) => r.is_current && r.entity_code === rp.entity_code) ??
          rpgStates.find((r) => r.is_current) ??
          rpgStates[0] ??
          null;

        const nextRpg: RpgStateRecord = existingRpg
          ? {
              ...existingRpg,
              entity_code: rp.entity_code || existingRpg.entity_code,
              chapter_num: targetChapter,
              is_current: true,
              age: rp.age ?? existingRpg.age,
              realm: rp.realm ?? existingRpg.realm,
              stats: rp.stats
                ? {
                    ...rp.stats,
                    hidden_decimals: existingRpg.stats.hidden_decimals ?? {},
                  }
                : existingRpg.stats,
              stat_caps: rp.stat_caps ?? existingRpg.stat_caps,
              lilith_tier: rp.lilith_tier ?? existingRpg.lilith_tier,
              skills: rp.skills && rp.skills.length > 0 ? rp.skills : existingRpg.skills,
              techniques: rp.techniques && rp.techniques.length > 0 ? rp.techniques : existingRpg.techniques,
              traits: rp.traits && rp.traits.length > 0 ? rp.traits : existingRpg.traits,
              currency: rp.currency ?? existingRpg.currency,
              inventory: rp.inventory && rp.inventory.length > 0 ? rp.inventory : existingRpg.inventory,
            }
          : {
              id: createUuid(),
              project_id: project.id,
              entity_code: rp.entity_code || 'CHAR_MC',
              chapter_num: targetChapter,
              is_current: true,
              age: rp.age ?? 20,
              realm: rp.realm ?? '',
              stats: {
                str: rp.stats?.str ?? 10,
                con: rp.stats?.con ?? 10,
                agi: rp.stats?.agi ?? 10,
                spi: rp.stats?.spi ?? 10,
                hidden_decimals: {},
              },
              stat_caps: rp.stat_caps ?? { cap_bonus_pct: 0, current_cap: 40 },
              lilith_tier: rp.lilith_tier ?? 0,
              skills: rp.skills ?? [],
              techniques: rp.techniques ?? [],
              traits: rp.traits ?? [],
              currency: rp.currency ?? { gold: 0, silver: 0, copper: 0, contribution: 0 },
              inventory: rp.inventory ?? [],
              created_at: now,
            };

        await adapterRef.current.saveRpgState(nextRpg);
        setRpgStates((prev) => {
          const exists = prev.some((r) => r.id === nextRpg.id);
          return exists ? prev.map((r) => (r.id === nextRpg.id ? nextRpg : r)) : [nextRpg, ...prev];
        });
        count += 1;
      }

      // Import Mục I guardrails into knowledge_matrix (preserving entity bindings!)
      if (parsedProfile?.guardrails?.length) {
        const targetChNum =
          parsedProfile.rpgProfile?.chapter_num ?? activeChapter?.chapter_num ?? project.current_chapter;
        const nextKm = [...knowledgeMatrix];
        for (const g of parsedProfile.guardrails) {
          const mappedKnown = (g.known_by ?? []).map((entityCode) => ({
            entity_code: entityCode.trim().toUpperCase(),
            since_chapter: targetChNum,
            note: `Nhập từ ${sourceName}`,
          }));
          const mappedUnknown = (g.unknown_to ?? []).map((u) => u.trim().toUpperCase());

          const existIdx = nextKm.findIndex(
            (k) =>
              k.secret_code.trim().toUpperCase() === g.secret_code.trim().toUpperCase() ||
              k.fact_summary.toLowerCase() === g.fact_summary.toLowerCase(),
          );
          if (existIdx >= 0) {
            const prev = nextKm[existIdx];
            const needsBindingUpdate =
              (prev.known_by.length === 0 && mappedKnown.length > 0) ||
              (prev.unknown_to.length === 0 && mappedUnknown.length > 0) ||
              prev.fact_summary !== g.fact_summary;
            if (needsBindingUpdate) {
              const updatedKm: KnowledgeMatrixEntry = {
                ...prev,
                fact_summary: g.fact_summary,
                known_by: prev.known_by.length > 0 ? prev.known_by : mappedKnown,
                unknown_to: prev.unknown_to.length > 0 ? prev.unknown_to : mappedUnknown,
                hard_guardrail: prev.hard_guardrail || g.hard_guardrail,
                updated_at: now,
              };
              await adapterRef.current.saveKnowledgeEntry(updatedKm);
              nextKm[existIdx] = updatedKm;
              count += 1;
            }
          } else {
            const entry: KnowledgeMatrixEntry = {
              id: createUuid(),
              project_id: project.id,
              secret_code: g.secret_code,
              fact_summary: g.fact_summary,
              known_by: mappedKnown,
              unknown_to: mappedUnknown,
              hard_guardrail: g.hard_guardrail,
              updated_at: now,
            };
            await adapterRef.current.saveKnowledgeEntry(entry);
            nextKm.push(entry);
            count += 1;
          }
        }
        setKnowledgeMatrix(nextKm);
      }

      // Import Mục VI no_repeat_checklist & bridge_excerpt onto the latest chapter before activeChapter
      // (or create anchor locked chapters when bootstrapping a fresh Ch.1 project from 01. ending at Ch.N)
      if (
        parsedProfile &&
        (parsedProfile.noRepeatChecklist ||
          parsedProfile.bridgeExcerpt ||
          parsedProfile.chapterSummaries.length > 0)
      ) {
        const prevChapters = chapters
          .filter((c) => activeChapter && c.chapter_num < activeChapter.chapter_num)
          .sort((a, b) => b.chapter_num - a.chapter_num);
        const sourceChNum =
          parsedProfile.rpgProfile?.chapter_num ??
          parsedProfile.chapterSummaries.at(-1)?.chapterNum;

        if (prevChapters[0]) {
          const targetCh = prevChapters[0];
          const updatedCh: ChapterRecord = {
            ...targetCh,
            no_repeat_checklist: parsedProfile.noRepeatChecklist || targetCh.no_repeat_checklist,
            bridge_excerpt: parsedProfile.bridgeExcerpt || targetCh.bridge_excerpt,
            summary_short: parsedProfile.latestChapterSummary || targetCh.summary_short,
          };
          await adapterRef.current.saveChapter(updatedCh);
          setChapters((prev) => prev.map((c) => (c.id === updatedCh.id ? updatedCh : c)));
        } else if (sourceChNum && sourceChNum >= 1) {
          const nextChapters = [...chapters];
          const makeAnchorChapter = (
            chapterNum: number,
            overrides: Partial<ChapterRecord>,
          ): ChapterRecord => ({
            id: createUuid(),
            project_id: project.id,
            chapter_num: chapterNum,
            title: `Chương ${chapterNum} (Mốc từ 01.)`,
            arc_code: activeArc?.arc_code ?? '',
            outline_json: {
              premise: '',
              tone: 'tone_1',
              pov_code: 'CHAR_RYAN',
              cliffhanger_goal: '',
              scene_cards: [],
            },
            scenes_json: [],
            ai_clean_draft: '',
            human_final_draft: '',
            summary_short: '',
            no_repeat_checklist: '',
            bridge_excerpt: '',
            status: 'locked',
            word_count: 0,
            delta_log: [],
            locked_at: now,
            ...overrides,
          });

          const existingAnchor = nextChapters.find((c) => c.chapter_num === sourceChNum);
          if (existingAnchor) {
            const updatedAnchor: ChapterRecord = {
              ...existingAnchor,
              no_repeat_checklist:
                parsedProfile.noRepeatChecklist || existingAnchor.no_repeat_checklist,
              bridge_excerpt: parsedProfile.bridgeExcerpt || existingAnchor.bridge_excerpt,
              summary_short: parsedProfile.latestChapterSummary || existingAnchor.summary_short,
              status: 'locked',
            };
            await adapterRef.current.saveChapter(updatedAnchor);
            const idx = nextChapters.findIndex((c) => c.id === updatedAnchor.id);
            if (idx >= 0) nextChapters[idx] = updatedAnchor;
          } else {
            const anchorSummary =
              parsedProfile.latestChapterSummary ||
              parsedProfile.chapterSummaries.find((s) => s.chapterNum === sourceChNum)?.summary ||
              '';
            const anchorCh = makeAnchorChapter(sourceChNum, {
              summary_short: anchorSummary,
              no_repeat_checklist: parsedProfile.noRepeatChecklist,
              bridge_excerpt: parsedProfile.bridgeExcerpt,
            });
            await adapterRef.current.saveChapter(anchorCh);
            nextChapters.push(anchorCh);
          }

          // Create previous summary anchor (e.g. Ch.146) when available and missing
          const prevSummaryRow = parsedProfile.chapterSummaries.find(
            (s) => s.chapterNum === sourceChNum - 1,
          );
          if (
            prevSummaryRow &&
            sourceChNum - 1 >= 1 &&
            !nextChapters.some((c) => c.chapter_num === prevSummaryRow.chapterNum)
          ) {
            const prevAnchor = makeAnchorChapter(prevSummaryRow.chapterNum, {
              summary_short: prevSummaryRow.summary,
            });
            await adapterRef.current.saveChapter(prevAnchor);
            nextChapters.push(prevAnchor);
          }

          // If the project only has the initial empty Ch.1 chapter, advance it to sourceChNum + 1 (e.g. Ch.148)
          if (
            chapters.length === 1 &&
            activeChapter &&
            activeChapter.chapter_num === 1 &&
            !activeChapter.human_final_draft.trim()
          ) {
            const targetChapterNum = sourceChNum + 1;
            const advancedCh: ChapterRecord = {
              ...activeChapter,
              chapter_num: targetChapterNum,
              title:
                activeChapter.title && !/^chương\s*1\b/i.test(activeChapter.title.trim())
                  ? activeChapter.title
                  : `Chương ${targetChapterNum}`,
            };
            await adapterRef.current.saveChapter(advancedCh);
            const idx = nextChapters.findIndex((c) => c.id === activeChapter.id);
            if (idx >= 0) nextChapters[idx] = advancedCh;

            const nextProject: ProjectRecord = {
              ...project,
              current_chapter: targetChapterNum,
            };
            await adapterRef.current.saveProject(nextProject);
            setProject?.(nextProject);
            setProjects?.((prev) =>
              prev.map((p) => (p.id === nextProject.id ? nextProject : p)),
            );
          }

          nextChapters.sort((a, b) => a.chapter_num - b.chapter_num);
          setChapters(nextChapters);
        } else if (activeChapter) {
          const updatedCh: ChapterRecord = {
            ...activeChapter,
            no_repeat_checklist: parsedProfile.noRepeatChecklist || activeChapter.no_repeat_checklist,
            bridge_excerpt: parsedProfile.bridgeExcerpt || activeChapter.bridge_excerpt,
            summary_short: parsedProfile.latestChapterSummary || activeChapter.summary_short,
          };
          await adapterRef.current.saveChapter(updatedCh);
          setChapters((prev) => prev.map((c) => (c.id === updatedCh.id ? updatedCh : c)));
        }
      }

      showToast(`Đã nạp ${count} mục từ "${sourceName}" vào Hồ sơ.`);
      return count;
    },
    [
      adapterRef,
      project,
      codexEntries,
      knowledgeMatrix,
      rpgStates,
      activeArc,
      ruleDocs,
      chapters,
      activeChapter,
      setProject,
      setProjects,
      setBackupSnapshots,
      setCodexEntries,
      setRpgStates,
      setKnowledgeMatrix,
      setChapters,
      showToast,
    ],
  );

  const handleImportLawCodexItems = useCallback(
    async (
      items: Array<{
        code: string;
        name: string;
        aliases: string[];
        one_line_index: string;
        public_layer: string;
        current_state: string;
        section_heading: string;
        source: '00b';
      }>,
      toArchiveCodes: string[],
      sourceName: string,
    ) => {
      if (!project || !adapterRef.current) return 0;

      const { createAtomicBackupSnapshot } = await import('../engines/backupVault');
      const snap = await createAtomicBackupSnapshot(adapterRef.current, {
        projectId: project.id,
        triggerReason: `pre_import_00b_laws_ch${activeChapter?.chapter_num ?? project.current_chapter}`,
        chapterNum: activeChapter?.chapter_num ?? project.current_chapter,
        codexEntries,
        knowledgeMatrix,
        rpgStates,
        activeArcOutline: activeArc,
        chapter: activeChapter,
        ruleDocs,
      });
      setBackupSnapshots((prev) => [toDeferredBackupSnapshot(snap), ...prev].slice(0, 20));

      const nextCodex = [...codexEntries];
      const now = new Date().toISOString();
      let count = 0;

      for (const it of items) {
        const idx = nextCodex.findIndex(
          (c) => c.code.trim().toUpperCase() === it.code.trim().toUpperCase(),
        );
        if (idx >= 0) {
          const prev = nextCodex[idx];
          const updated: CodexEntry = {
            ...prev,
            category: 'mechanic_law',
            name: it.name,
            aliases: Array.from(new Set([...(prev.aliases ?? []), ...it.aliases])),
            status: 'active',
            one_line_index: it.one_line_index,
            public_layer: it.public_layer,
            current_state: it.current_state,
            metadata: {
              ...(prev.metadata ?? {}),
              source: '00b',
              section_heading: it.section_heading,
              last_import_source: sourceName,
            },
            updated_at: now,
          };
          await adapterRef.current.saveCodexEntry(updated);
          nextCodex[idx] = updated;
        } else {
          const created: CodexEntry = {
            id: createUuid(),
            project_id: project.id,
            code: it.code,
            category: 'mechanic_law',
            name: it.name,
            aliases: it.aliases,
            status: 'active',
            one_line_index: it.one_line_index,
            public_layer: it.public_layer,
            secret_layer: '',
            voice_speech: '',
            current_state: it.current_state,
            metadata: {
              source: '00b',
              section_heading: it.section_heading,
              last_import_source: sourceName,
            },
            updated_at: now,
          };
          await adapterRef.current.saveCodexEntry(created);
          nextCodex.push(created);
        }
        count += 1;
      }

      const archiveSet = new Set(toArchiveCodes.map((c) => c.trim().toUpperCase()));
      for (let i = 0; i < nextCodex.length; i += 1) {
        if (archiveSet.has(nextCodex[i].code.trim().toUpperCase())) {
          const archived: CodexEntry = {
            ...nextCodex[i],
            status: 'archived',
            updated_at: now,
          };
          await adapterRef.current.saveCodexEntry(archived);
          nextCodex[i] = archived;
        }
      }

      setCodexEntries(nextCodex);
      showToast(
        `Đã đồng bộ ${count} thẻ Luật (LAW_*)${toArchiveCodes.length ? `, lưu trữ ${toArchiveCodes.length} thẻ cũ` : ''}.`,
      );
      return count;
    },
    [
      adapterRef,
      project,
      codexEntries,
      knowledgeMatrix,
      rpgStates,
      activeArc,
      ruleDocs,
      activeChapter,
      setBackupSnapshots,
      setCodexEntries,
      showToast,
    ],
  );

  const handleImportChapters = useCallback(
    async (
      items: ParsedChapterImportItem[],
      options: {
        overwriteExisting: boolean;
        defaultArcCode?: string;
        sourceName: string;
        onProgress?: (done: number, total: number) => void;
      },
    ): Promise<{ created: number; updated: number; skipped: number }> => {
      if (!project || !adapterRef.current || items.length === 0) {
        return { created: 0, updated: 0, skipped: 0 };
      }

      const existingByNum = new Map<number, ChapterRecord>();
      for (const ch of chapters) {
        existingByNum.set(ch.chapter_num, ch);
      }

      const willOverwrite =
        options.overwriteExisting && items.some((it) => existingByNum.has(it.chapter_num));
      if (willOverwrite) {
        const { createAtomicBackupSnapshot } = await import('../engines/backupVault');
        const snap = await createAtomicBackupSnapshot(adapterRef.current, {
          projectId: project.id,
          triggerReason: `pre_import_chapters_ch${activeChapter?.chapter_num ?? project.current_chapter}`,
          chapterNum: activeChapter?.chapter_num ?? project.current_chapter,
          codexEntries,
          knowledgeMatrix,
          rpgStates,
          activeArcOutline: activeArc,
          chapter: activeChapter,
          ruleDocs,
        });
        setBackupSnapshots((prev) => [toDeferredBackupSnapshot(snap), ...prev].slice(0, 20));
      }

      const fallbackArcCode = options.defaultArcCode || activeArc?.arc_code || '01.';
      const nextByNum = new Map<number, ChapterRecord>(existingByNum);
      const toSave: ChapterRecord[] = [];
      let created = 0;
      let updated = 0;
      let skipped = 0;
      let maxChapterNum = project.current_chapter;

      for (const it of items) {
        const existing = existingByNum.get(it.chapter_num);
        if (existing) {
          if (!options.overwriteExisting) {
            skipped += 1;
            continue;
          }
          const { body_deferred: _bodyDeferred, ...existingBase } = existing;
          const updatedCh: ChapterRecord = {
            ...existingBase,
            title: it.title || existing.title,
            human_final_draft: it.content,
            word_count: it.word_count || countWords(it.content),
            bridge_excerpt: computeBridgeExcerpt(it.content),
          };
          toSave.push(updatedCh);
          nextByNum.set(updatedCh.chapter_num, updatedCh);
          updated += 1;
        } else {
          const newCh: ChapterRecord = {
            id: createUuid(),
            project_id: project.id,
            arc_code: fallbackArcCode,
            chapter_num: it.chapter_num,
            title: it.title || `Chương ${it.chapter_num}`,
            status: 'drafting',
            outline_json: {
              pov_code: '',
              tone: 'tone_1',
              premise: '',
              cliffhanger_goal: '',
              scene_cards: [],
            },
            scenes_json: [],
            ai_clean_draft: '',
            human_final_draft: it.content,
            summary_short: '',
            no_repeat_checklist: '',
            bridge_excerpt: computeBridgeExcerpt(it.content),
            delta_log: [],
            word_count: it.word_count || countWords(it.content),
            locked_at: null,
          };
          toSave.push(newCh);
          nextByNum.set(newCh.chapter_num, newCh);
          created += 1;
        }
        if (it.chapter_num > maxChapterNum) {
          maxChapterNum = it.chapter_num;
        }
      }

      const BATCH_SIZE = 10;
      for (let i = 0; i < toSave.length; i += BATCH_SIZE) {
        const chunk = toSave.slice(i, i + BATCH_SIZE);
        await Promise.all(chunk.map((ch) => adapterRef.current!.saveChapter(ch)));
        options.onProgress?.(Math.min(i + chunk.length, toSave.length), toSave.length);
      }

      if (toSave.length > 0) {
        const sortedChapters = Array.from(nextByNum.values()).sort(
          (a, b) => a.chapter_num - b.chapter_num,
        );
        setChapters(sortedChapters);
      }

      if (maxChapterNum > project.current_chapter) {
        const nextProject: ProjectRecord = {
          ...project,
          current_chapter: maxChapterNum,
        };
        await adapterRef.current.saveProject(nextProject);
        setProject?.(nextProject);
        setProjects?.((prev) => prev.map((p) => (p.id === nextProject.id ? nextProject : p)));
      }

      showToast(
        `Nhập chương (${options.sourceName}): +${created} mới · ${updated} ghi đè${skipped > 0 ? ` · ${skipped} bỏ qua` : ''}.`,
      );
      return { created, updated, skipped };
    },
    [
      adapterRef,
      project,
      chapters,
      activeChapter,
      codexEntries,
      knowledgeMatrix,
      rpgStates,
      activeArc,
      ruleDocs,
      setBackupSnapshots,
      setChapters,
      setProject,
      setProjects,
      showToast,
    ],
  );

  return {
    handleQuickAddBannedPhrase,
    handleSaveBannedRule,
    handleDeleteBannedRule,
    handleSeedDefaultSkills,
    handleImportRuleDocFromDrive,
    handlePushBackupToDrive,
    handleCommitBatchDocs,
    handleImportCodex01Items,
    handleImportLawCodexItems,
    handleImportChapters,
  };
}
