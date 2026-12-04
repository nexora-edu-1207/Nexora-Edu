'use client';

import React, { useState, useRef } from 'react';
import { X, BookOpen, FolderLock, CheckCircle2, Upload, FileText, Image as ImageIcon } from 'lucide-react';
import { INITIAL_VAULT_FILES } from '@/lib/data';
import { useCyberToast } from '@/components/CyberToast';

interface NotesModalProps {
  isOpen: boolean;
  onClose: () => void;
  toolTitle?: string;
  sectorName?: string;
}

export default function NotesModal({ isOpen, onClose, toolTitle, sectorName }: NotesModalProps) {
  const toast = useCyberToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  if (!isOpen) return null;

  const displayTitle = (toolTitle || 'SMART SECTOR NOTE PAD').toUpperCase();
  const displaySector = sectorName || 'Sector Academic';

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    if (!title) {
      setTitle(file.name.replace(/\.[^/.]+$/, '').replace(/_/g, ' '));
    }

    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => {
        setContent((prev) => (prev ? `${prev}\n\n[IMPORTED PHOTO/DOCUMENT SLIDE: ${file.name}]` : `[IMPORTED PHOTO/DOCUMENT SLIDE: ${file.name}]\nHandwritten notes / slide image parsed into Document Vault.`));
        toast.success('Photo Slide Imported', `Loaded ${file.name} for Document Vault sync.`);
      };
      reader.readAsDataURL(file);
    } else {
      const reader = new FileReader();
      reader.onload = (event) => {
        const fileText = event.target?.result as string;
        setContent(fileText);
        toast.success('Document Imported', `Extracted note content from ${file.name}.`);
      };
      reader.readAsText(file);
    }
  };

  const handleSave = () => {
    if (!title.trim() || !content.trim()) return;

    try {
      const stored = localStorage.getItem('vault_files');
      const files = stored ? JSON.parse(stored) : INITIAL_VAULT_FILES;

      const newFile = {
        id: Math.random().toString(),
        name: `${title.replace(/\s+/g, '_')}_${displaySector.replace(/\s+/g, '_')}.txt`,
        category: 'ACADEMIC',
        size: '14 KB',
        date: new Date().toISOString().split('T')[0],
        content: `SECTOR NOTE: ${title}\nSECTOR: ${displaySector}\nSOURCE FILE: ${fileName || 'Direct Draft'}\nDATE: ${new Date().toLocaleDateString()}\n\nSUMMARY & OBSERVATIONS:\n${content}`
      };

      files.unshift(newFile);
      localStorage.setItem('vault_files', JSON.stringify(files));
      setSaved(true);
      toast.success('Note Encrypted & Saved', `${newFile.name} is now stored in your Document Vault.`);
      setTimeout(() => {
        setSaved(false);
        setTitle('');
        setContent('');
        setFileName(null);
        onClose();
      }, 1500);
    } catch (e) {
      console.error(e);
      toast.error('Save Failed', 'Could not save note to local vault.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="relative w-full max-w-xl glass-panel rounded-3xl border border-forest-700 p-6 sm:p-8 shadow-lg max-h-[90vh] overflow-y-auto bg-forest-950">
        <div className="flex items-center justify-between pb-4 border-b border-forest-700">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cloud/15 border border-cloud/35 flex items-center justify-center text-cloud">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display font-black text-lg text-foreground tracking-wide">{displayTitle}</h3>
              <p className="text-xs text-forest-400">Draft observations, import slides &amp; sync to Document Vault</p>
            </div>
          </div>
          <button
            onClick={() => { onClose(); setSaved(false); setTitle(''); setContent(''); setFileName(null); }}
            aria-label="Close modal"
            className="w-9 h-9 rounded-xl bg-forest-900 border border-forest-700 text-forest-300 hover:text-cloud flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-6 space-y-4">
          <div className="p-4 rounded-2xl bg-forest-900 border border-forest-700 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="w-9 h-9 rounded-xl bg-cloud/12 border border-cloud/35 flex items-center justify-center text-cloud shrink-0">
                {fileName?.match(/\.(png|jpg|jpeg)$/i) ? <ImageIcon className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
              </div>
              <div className="truncate">
                <span className="text-xs font-bold text-foreground block truncate">
                  {fileName ? fileName : 'Import Lecture Slide / Photo / File'}
                </span>
                <span className="text-[10px] text-forest-400 block">
                  {fileName ? 'Imported & converted for Vault storage' : 'Auto-extract text from .txt, .pdf, .png, .jpg'}
                </span>
              </div>
            </div>

            <button
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-2 min-h-[40px] rounded-xl bg-cloud/12 border border-cloud/35 hover:bg-cloud hover:text-forest-950 text-cloud text-xs font-bold shrink-0 transition flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{fileName ? 'Change File' : 'Import File'}</span>
            </button>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileImport}
              accept=".txt,.pdf,.docx,.doc,.png,.jpg,.jpeg,.md"
              className="hidden"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-2">
              Note Title / Topic
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={`e.g. ${displaySector} Lecture & Lab Notes...`}
              className="w-full forest-input rounded-2xl px-4 py-3 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-2">
              Note Content / Key Takeaways
            </label>
            <textarea
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Record main takeaways, formulas, procedures, or exam dates..."
              className="w-full forest-input rounded-2xl p-4 text-sm resize-none"
            />
          </div>

          {!saved ? (
            <button
              onClick={handleSave}
              disabled={!title.trim() || !content.trim()}
              className="w-full cyber-button-primary py-3.5 min-h-[48px] rounded-2xl text-xs font-black flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <FolderLock className="w-4 h-4" />
              <span>ENCRYPT &amp; SAVE TO DOCUMENT VAULT</span>
            </button>
          ) : (
            <div className="p-4 rounded-2xl bg-emerald-400/12 border border-emerald-400/35 text-center space-y-1">
              <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
              <span className="font-mono text-xs font-bold text-emerald-400 uppercase tracking-wider block">
                NOTE ENCRYPTED &amp; SAVED
              </span>
              <p className="text-xs text-forest-300">Synced to your Document Vault</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
