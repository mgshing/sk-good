import { useState } from 'react';
import type { ItemGroup } from '../lib/storage';
import {
  addCode,
  createGroup,
  deleteGroup,
  groupCandidates,
  moveGroup,
  removeCode,
  renameGroup,
} from '../lib/groups';

export interface GroupCandidateItem {
  code: string;
  nameJp: string;
  nameZh: string;
}

interface Props {
  items: GroupCandidateItem[];
  groups: ItemGroup[];
  onChange: (groups: ItemGroup[]) => void;
  onClose: () => void;
}

function candidateLabel(item: GroupCandidateItem): string {
  const name = item.nameZh || item.nameJp;
  return name ? `${item.code}　${name}` : item.code;
}

export function GroupModal({ items, groups, onChange, onClose }: Props) {
  const [openId, setOpenId] = useState<string | null>(groups[0]?.id ?? null);
  const [query, setQuery] = useState('');
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  const openGroup = groups.find((g) => g.id === openId);
  const candidates = groupCandidates(items, openGroup, query);

  const startRename = (g: ItemGroup) => {
    setEditingId(g.id);
    setEditName(g.name);
  };

  const commitRename = () => {
    if (editingId !== null) onChange(renameGroup(groups, editingId, editName));
    setEditingId(null);
    setEditName('');
  };

  const add = () => {
    if (newName.trim() === '') return;
    const next = createGroup(groups, newName);
    onChange(next);
    setOpenId(next[next.length - 1]?.id ?? null);
    setNewName('');
  };

  return (
    <div className="group-overlay" onClick={onClose}>
      <div
        className="group-modal"
        role="dialog"
        aria-modal="true"
        aria-label="貨品群組"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="group-head">
          <span>貨品群組</span>
          <button type="button" className="group-close" aria-label="關閉" onClick={onClose}>
            ✕
          </button>
        </div>
        <p className="group-hint">
          建立群組（例：火鍋組、茶飲組），把貨品加入；開啟「依群組顯示」後，
          群組區塊會顯示在列表前面，同一貨品可以屬於多個群組。
        </p>

        <div className="group-add">
          <input
            type="text"
            value={newName}
            placeholder="新群組名稱"
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') add();
            }}
          />
          <button type="button" className="primary" onClick={add}>
            新增群組
          </button>
        </div>

        <ul className="group-list">
          {groups.length === 0 ? (
            <li className="group-empty">還沒有群組，先新增一個吧。</li>
          ) : null}
          {groups.map((g, index) => {
            const isOpen = g.id === openId;
            return (
              <li key={g.id} className="group-item">
                <div className="group-row">
                  {editingId === g.id ? (
                    <input
                      type="text"
                      className="group-rename"
                      value={editName}
                      autoFocus
                      onChange={(e) => setEditName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename();
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                    />
                  ) : (
                    <button
                      type="button"
                      className="group-toggle"
                      onClick={() => setOpenId(isOpen ? null : g.id)}
                    >
                      <span className="group-name">{g.name}</span>
                      <span className="group-count">{g.codes.length} 項</span>
                    </button>
                  )}
                  {editingId === g.id ? (
                    <>
                      <button type="button" className="group-btn" aria-label={`確定改名`} onClick={commitRename}>
                        ✓
                      </button>
                      <button
                        type="button"
                        className="group-btn"
                        aria-label="取消改名"
                        onClick={() => setEditingId(null)}
                      >
                        ✕
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="group-btn"
                        aria-label={`改名 ${g.name}`}
                        onClick={() => startRename(g)}
                      >
                        ✎
                      </button>
                      <button
                        type="button"
                        className="group-btn"
                        aria-label={`上移 ${g.name}`}
                        disabled={index === 0}
                        onClick={() => onChange(moveGroup(groups, g.id, -1))}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="group-btn"
                        aria-label={`下移 ${g.name}`}
                        disabled={index === groups.length - 1}
                        onClick={() => onChange(moveGroup(groups, g.id, 1))}
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className="group-btn"
                        aria-label={`刪除 ${g.name}`}
                        onClick={() => {
                          if (g.codes.length > 0 && !window.confirm(`刪除群組「${g.name}」？（${g.codes.length} 項貨品會離開此群組）`)) return;
                          onChange(deleteGroup(groups, g.id));
                          if (isOpen) setOpenId(null);
                        }}
                      >
                        🗑
                      </button>
                    </>
                  )}
                </div>

                {isOpen ? (
                  <div className="group-members">
                    <div className="group-search">
                      <input
                        type="text"
                        value={query}
                        placeholder="搜尋貨號 / 日文名 / 中文名"
                        onChange={(e) => setQuery(e.target.value)}
                      />
                    </div>

                    {g.codes.length > 0 ? (
                      <ul className="group-member-list">
                        {g.codes.map((code) => {
                          const item = items.find((i) => i.code === code);
                          return (
                            <li key={code} className="group-member">
                              <span>{item ? candidateLabel(item) : code}</span>
                              <button
                                type="button"
                                className="group-btn"
                                aria-label={`移除 ${code}`}
                                onClick={() => onChange(removeCode(groups, g.id, code))}
                              >
                                ✕
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="group-empty">此群組還沒有貨品，用下面的搜尋加入。</p>
                    )}

                    <p className="group-candidates-title">加入貨品：</p>
                    <ul className="group-candidates">
                      {candidates.length === 0 ? (
                        <li className="group-empty">沒有符合的貨品</li>
                      ) : null}
                      {candidates.slice(0, 30).map((item) => (
                        <li key={item.code} className="group-candidate">
                          <span>{candidateLabel(item)}</span>
                          <button
                            type="button"
                            className="group-btn"
                            aria-label={`加入 ${item.code}`}
                            onClick={() => onChange(addCode(groups, g.id, item.code))}
                          >
                            ＋
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>

        <div className="group-foot">
          <button type="button" className="primary group-done" onClick={onClose}>
            完成
          </button>
        </div>
      </div>
    </div>
  );
}
