import { useMemo, useState } from 'react';
import { FileSpreadsheet, Loader2, X } from 'lucide-react';
import {
  IMPORT_FIELDS,
  IMPORT_FIELD_LABELS,
  mapImportRows,
  parseDelimitedTable,
  suggestColumnMap,
  type ImportColumnMap,
  type ImportField,
} from '../../shared/import';
import { api } from '../lib/api';

interface ImportListModalProps {
  open: boolean;
  onClose: () => void;
  onImported: (count: number) => void;
}

const NONE = 'none';

export function ImportListModal({ open, onClose, onImported }: ImportListModalProps) {
  const [text, setText] = useState('');
  const [columnMap, setColumnMap] = useState<ImportColumnMap | null>(null);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const table = useMemo(() => parseDelimitedTable(text), [text]);
  const activeMap = columnMap ?? suggestColumnMap(table.headers);
  const drafts = useMemo(
    () => (table.rows.length ? mapImportRows(table, activeMap) : []),
    [table, activeMap]
  );
  const ready = drafts.filter((draft) => draft.input);
  const problems = drafts.filter((draft) => draft.error);

  const setField = (field: ImportField, value: string) => {
    setColumnMap({ ...activeMap, [field]: value === NONE ? null : Number(value) });
  };

  const commit = async () => {
    const rows = ready.flatMap((draft) => (draft.input ? [draft.input] : []));
    if (!rows.length) return;
    setImporting(true);
    setError(null);
    try {
      const result = await api.commitImport(rows);
      setText('');
      setColumnMap(null);
      onImported(result.created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setImporting(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-zinc-950/50 p-0 sm:items-center sm:p-6">
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-t-3xl bg-white shadow-xl sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
          <h2 className="inline-flex items-center gap-2 text-base font-semibold text-zinc-900">
            <FileSpreadsheet className="h-4 w-4" /> Import a list
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <textarea
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setColumnMap(null);
            }}
            rows={6}
            placeholder={'Brand,Color,Material,Weight,Location\nHatchbox,Black,PLA,1000,Workshop / Shelf 1'}
            className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 font-mono text-xs"
          />
          {table.headers.length > 0 && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {IMPORT_FIELDS.map((field) => (
                <label key={field} className="text-xs font-medium text-zinc-600">
                  {IMPORT_FIELD_LABELS[field]}
                  <select
                    value={activeMap[field] ?? NONE}
                    onChange={(e) => setField(field, e.target.value)}
                    className="mt-1 w-full rounded-lg border border-zinc-300 px-2 py-2 text-sm text-zinc-900"
                  >
                    <option value={NONE}>Skip</option>
                    {table.headers.map((header, index) => (
                      <option key={`${header}-${index}`} value={index}>
                        {header || `Column ${index + 1}`}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          )}
          {drafts.length > 0 && (
            <div className="rounded-xl border border-zinc-200">
              <p className="border-b border-zinc-200 px-3 py-2 text-xs text-zinc-500">
                {ready.length} ready, {problems.length} skipped
              </p>
              <ul className="max-h-48 divide-y divide-zinc-100 overflow-y-auto">
                {drafts.slice(0, 12).map((draft) => (
                  <li key={draft.rowNumber} className="px-3 py-1.5 text-xs">
                    {draft.input ? (
                      <span className="text-zinc-800">
                        {draft.input.brand} {draft.input.colorName}
                        <span className="text-zinc-400"> · {draft.input.material}</span>
                      </span>
                    ) : (
                      <span className="text-red-600">Row {draft.rowNumber}: {draft.error}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
        </div>
        <div className="border-t border-zinc-200 px-5 py-4">
          <button
            type="button"
            onClick={() => void commit()}
            disabled={importing || ready.length === 0}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {importing && <Loader2 className="h-4 w-4 animate-spin" />}
            Import {ready.length || ''} {ready.length === 1 ? 'spool' : 'spools'}
          </button>
        </div>
      </div>
    </div>
  );
}
