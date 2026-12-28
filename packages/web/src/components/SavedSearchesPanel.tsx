import { useMemo, useState } from 'react';
import { describeSearch, type FilterState } from '../filters';
import type { SavedSearch } from '../saved-searches';
import { Modal } from './Modal';

interface Props {
  saved: SavedSearch[];
  filters: FilterState;
  currentCount: number;
  exporting: boolean;
  onSave: (name: string) => void;
  onLoad: (search: SavedSearch) => void;
  onDelete: (id: string) => void;
  onExport: (ids: string[]) => void;
  onClose: () => void;
}

export function SavedSearchesPanel({ saved, filters, currentCount, exporting, onSave, onLoad, onDelete, onExport, onClose }: Props) {
  const [name, setName] = useState('');
  const [selected, setSelected] = useState<Set<string>>(() => new Set(saved.map((s) => s.id)));

  const selectedSaved = useMemo(() => saved.filter((s) => selected.has(s.id)), [saved, selected]);
  const allSelected = saved.length > 0 && selectedSaved.length === saved.length;
  const currentName = describeSearch(filters, currentCount);

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(saved.map((s) => s.id)));
  }

  return (
    <Modal
      eyebrow="Export & saved searches"
      title="Saved searches"
      onClose={onClose}
      wide
      footer={
        <>
          <p className="micro">
            Saved in this browser only (localStorage). Exports always use the latest dataset, so counts can differ from when you saved.
          </p>
          <div className="link-row">
            <button type="button" className="btn btn-small btn-primary" disabled={exporting || selectedSaved.length === 0} onClick={() => onExport(selectedSaved.map((s) => s.id))}>
              {exporting ? 'Building workbook…' : `Export selected (${selectedSaved.length}) as .xlsx`}
            </button>
            <button type="button" className="btn btn-small btn-ghost" onClick={onClose}>
              Close
            </button>
          </div>
        </>
      }
    >
      <section className="save-current">
        <h3>Save the current search</h3>
        <p className="micro">Current view: {currentName}</p>
        <form
          className="save-form"
          onSubmit={(e) => {
            e.preventDefault();
            onSave(name);
            setName('');
          }}
        >
          <label className="sr-only" htmlFor="saved-search-name">
            Name this search (optional)
          </label>
          <input id="saved-search-name" type="text" maxLength={70} placeholder="Optional name, e.g. “France + robotics, no GRE”" value={name} onChange={(e) => setName(e.target.value)} />
          <button type="submit" className="btn btn-small btn-primary">
            Save current search
          </button>
        </form>
      </section>

      {saved.length === 0 ? (
        <p className="empty-note">No saved searches yet. Filter the list, then come back and save it — or export the current results straight from the toolbar.</p>
      ) : (
        <>
          <div className="saved-toolbar">
            <label className="check check-inline">
              <input type="checkbox" checked={allSelected} onChange={toggleAll} />
              <span className="check-box" aria-hidden />
              <span className="check-label">{allSelected ? 'Clear all' : 'Select all'}</span>
            </label>
            <span className="micro">{saved.length} saved</span>
          </div>
          <ul className="saved-list">
            {saved.map((s) => (
              <li key={s.id} className="saved-row">
                <label className="check check-inline saved-check">
                  <input type="checkbox" checked={selected.has(s.id)} onChange={() => toggle(s.id)} />
                  <span className="check-box" aria-hidden />
                  <span className="check-label">
                    <strong>{s.name}</strong>
                  </span>
                </label>
                <p className="saved-desc">{describeSearch(s.filters, s.count)}</p>
                <p className="micro">Saved {s.createdAt.slice(0, 10)}</p>
                <div className="saved-actions">
                  <button type="button" className="btn btn-small" onClick={() => onLoad(s)}>
                    Load
                  </button>
                  <button type="button" className="btn btn-small btn-ghost" onClick={() => onDelete(s.id)} aria-label={`Delete ${s.name}`}>
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </Modal>
  );
}
