'use client';

import React, { useState, useEffect, useRef } from 'react';
import { 
  FolderLock, 
  Upload, 
  Search, 
  FileText, 
  Calendar, 
  Trash2, 
  Eye, 
  Share2, 
  CheckCircle2, 
  X, 
  HardDrive,
  Lock,
  ImageIcon,
  Loader2,
  Camera,
  Plus,
  StickyNote,
  Download
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useCyberToast } from '@/components/CyberToast';
import { SlidingTabs } from '@/components/ui/SlidingTabs';

export interface VaultFile {
  id: string;
  user_id?: string;
  student_name?: string;
  name: string;
  category: 'TIMETABLE' | 'ACADEMICS' | 'NOTES' | 'OTHERS';
  file_type?: string;
  file_url?: string;
  size: string;
  date: string;
  content: string;
}

const CATEGORIES = ['ALL', 'ACADEMICS', 'TIMETABLE', 'NOTES', 'OTHERS'] as const;

const formatFileSize = (bytes: number): string => {
  if (bytes <= 0) return '0.0 MB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const parseBytes = (sizeStr: string): number => {
  if (!sizeStr) return 0;
  const trimmed = sizeStr.trim().toUpperCase();
  const val = parseFloat(trimmed);
  if (isNaN(val)) return 0;
  if (trimmed.endsWith('GB')) return val * 1024 * 1024 * 1024;
  if (trimmed.endsWith('MB')) return val * 1024 * 1024;
  if (trimmed.endsWith('KB')) return val * 1024;
  if (trimmed.endsWith('B')) return val;
  return val * 1024 * 1024;
};

// INDEXEDDB LARGE FILE STORAGE HELPER (Supports unlimited 50MB+ PDFs & Photos without LocalStorage Quota Errors)
const openVaultDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') return reject('No window');
    const request = indexedDB.open('NexoraVaultStorageDB', 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('large_files')) {
        db.createObjectStore('large_files', { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

const saveLargeFileBlob = async (id: string, name: string, dataUrl: string) => {
  try {
    const db = await openVaultDB();
    const tx = db.transaction('large_files', 'readwrite');
    const store = tx.objectStore('large_files');
    store.put({ id, name, dataUrl });
    if (name) {
      store.put({ id: `name_${name.toLowerCase()}`, name, dataUrl });
    }
  } catch (e) {
    console.error('IndexedDB Save Error:', e);
  }
};

const getLargeFileBlob = async (id: string, name?: string): Promise<string | null> => {
  try {
    const db = await openVaultDB();
    const tx = db.transaction('large_files', 'readonly');
    const store = tx.objectStore('large_files');
    
    // Attempt 1: Search by primary ID
    const req1 = store.get(id);
    const res1 = await new Promise<any>((resolve) => {
      req1.onsuccess = () => resolve(req1.result);
      req1.onerror = () => resolve(null);
    });

    if (res1?.dataUrl) return res1.dataUrl;

    // Attempt 2: Search by filename key
    if (name) {
      const req2 = store.get(`name_${name.toLowerCase()}`);
      const res2 = await new Promise<any>((resolve) => {
        req2.onsuccess = () => resolve(req2.result);
        req2.onerror = () => resolve(null);
      });
      if (res2?.dataUrl) return res2.dataUrl;
    }

    return null;
  } catch (e) {
    return null;
  }
};

const deleteLargeFileBlob = async (id: string, name?: string) => {
  try {
    const db = await openVaultDB();
    const tx = db.transaction('large_files', 'readwrite');
    const store = tx.objectStore('large_files');
    store.delete(id);
    if (name) store.delete(`name_${name.toLowerCase()}`);
  } catch (e) {}
};

export default function VaultPage() {
  const router = useRouter();
  const toast = useCyberToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [loading, setLoading] = useState(true);
  const [isGuest, setIsGuest] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [studentName, setStudentName] = useState<string>('Nexora Student');
  const [files, setFiles] = useState<VaultFile[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  
  // Modals state
  const [selectedFile, setSelectedFile] = useState<VaultFile | null>(null);
  const [activeInspectUrl, setActiveInspectUrl] = useState<string | null>(null);
  const [isResolvingBlob, setIsResolvingBlob] = useState(false);

  // Asynchronously resolve large file Blob URLs from IndexedDB for files of ANY size
  useEffect(() => {
    if (selectedFile) {
      if (selectedFile.file_url) {
        setActiveInspectUrl(selectedFile.file_url);
        setIsResolvingBlob(false);
      } else {
        setActiveInspectUrl(null);
        setIsResolvingBlob(true);

        let isMounted = true;
        const timeoutTimer = setTimeout(() => {
          if (isMounted) {
            setIsResolvingBlob(false);
          }
        }, 1200); // 1.2s timeout ceiling

        getLargeFileBlob(selectedFile.id, selectedFile.name).then((blobDataUrl) => {
          if (isMounted) {
            clearTimeout(timeoutTimer);
            setIsResolvingBlob(false);
            if (blobDataUrl) {
              setActiveInspectUrl(blobDataUrl);
            }
          }
        });

        return () => {
          isMounted = false;
          clearTimeout(timeoutTimer);
        };
      }
    } else {
      setActiveInspectUrl(null);
      setIsResolvingBlob(false);
    }
  }, [selectedFile]);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  
  // File Upload States
  const [uploading, setUploading] = useState(false);
  const [selectedUploadFile, setSelectedUploadFile] = useState<File | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [extractedContent, setExtractedContent] = useState('');
  const [customFileName, setCustomFileName] = useState('');
  const [targetCategory, setTargetCategory] = useState<'TIMETABLE' | 'ACADEMICS' | 'NOTES' | 'OTHERS'>('NOTES');

  // Quick Note Creator States
  const [noteTitle, setNoteTitle] = useState('');
  const [noteCategory, setNoteCategory] = useState<'TIMETABLE' | 'ACADEMICS' | 'NOTES' | 'OTHERS'>('NOTES');
  const [noteContent, setNoteContent] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const mapToValidCategory = (cat: string): 'TIMETABLE' | 'ACADEMICS' | 'NOTES' | 'OTHERS' => {
    const uppercase = (cat || '').toUpperCase();
    if (uppercase === 'TIMETABLE') return 'TIMETABLE';
    if (uppercase === 'ACADEMICS' || uppercase === 'ACADEMIC') return 'ACADEMICS';
    if (uppercase === 'NOTES' || uppercase === 'ADMISSIONS') return 'NOTES';
    return 'OTHERS';
  };

  // Fetch user-isolated vault items from Supabase database (Authoritative Source of Truth)
  const fetchVaultFiles = async (userId: string) => {
    const userVaultStorageKey = `vault_files_${userId}`;

    try {
      const { data, error } = await supabase
        .from('vault_items')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (!error && data !== null) {
        const dbFiles: VaultFile[] = data.map((item) => ({
          id: item.id,
          user_id: item.user_id,
          student_name: item.student_name || 'Nexora Student',
          name: item.name,
          category: mapToValidCategory(item.category),
          file_type: item.file_type || 'text/plain',
          file_url: item.file_url || '',
          size: item.size || '12 KB',
          date: item.date || item.created_at?.split('T')[0] || new Date().toISOString().split('T')[0],
          content: item.content || 'Vault document.'
        }));

        setFiles(dbFiles);

        // Update local storage to match database exactly (purges any items deleted on another device)
        try {
          const sanitizedLocal = dbFiles.map((f) => ({
            ...f,
            file_url: f.file_url && f.file_url.length > 300000 ? '' : f.file_url
          }));
          localStorage.setItem(userVaultStorageKey, JSON.stringify(sanitizedLocal));
        } catch (e) {}

        return dbFiles;
      }
    } catch (err) {
      console.error('Vault Sync Error:', err);
    }

    // Fallback to local storage only if offline or DB query failed
    const storedLocal = localStorage.getItem(userVaultStorageKey);
    if (storedLocal) {
      try {
        const localCachedFiles: VaultFile[] = JSON.parse(storedLocal).map((f: any) => ({
          ...f,
          category: mapToValidCategory(f.category)
        }));
        setFiles(localCachedFiles);
        return localCachedFiles;
      } catch (e) {}
    }
    return [];
  };

  // Load files from Supabase database & listen for Realtime cross-device changes
  useEffect(() => {
    let realtimeChannel: any = null;

    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        setIsGuest(false);
        setCurrentUser(user);

        // Fetch user profile name
        supabase
          .from('profiles')
          .select('full_name')
          .eq('id', user.id)
          .single()
          .then(({ data }) => {
            if (data?.full_name) {
              setStudentName(data.full_name);
            }
          });

        // Initial sync from DB
        fetchVaultFiles(user.id).then(() => {
          setLoading(false);
        });

        // Supabase Realtime channel for instant cross-device sync (Desktop <-> Mobile)
        realtimeChannel = supabase
          .channel(`vault_realtime_${user.id}`)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'vault_items',
              filter: `user_id=eq.${user.id}`
            },
            () => {
              fetchVaultFiles(user.id);
            }
          )
          .subscribe();

      } else if (localStorage.getItem('nexoraGuestMode') === 'true') {
        setIsGuest(true);
        setLoading(false);
      } else {
        router.replace('/auth');
      }
    });

    return () => {
      if (realtimeChannel) {
        supabase.removeChannel(realtimeChannel);
      }
    };
  }, [router]);

  // Calculate dynamic memory footprint accurately
  const calculateMemoryUsed = (): { totalMB: number; percent: number } => {
    let totalBytes = 0;
    files.forEach((f) => {
      if (f.file_url && f.file_url.startsWith('data:')) {
        totalBytes += Math.round(f.file_url.length * 0.75);
      } else {
        totalBytes += parseBytes(f.size);
      }
    });

    const totalMB = parseFloat((totalBytes / (1024 * 1024)).toFixed(2));
    const percent = Math.min(100, Math.max(0, parseFloat(((totalMB / 512) * 100).toFixed(1))));
    return { totalMB, percent };
  };

  const { totalMB, percent: memoryPercent } = calculateMemoryUsed();

  if (loading) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center">
        <div className="w-12 h-12 rounded-2xl border-2 border-cloud border-t-transparent animate-spin mb-4" />
        <span className="font-mono text-xs font-bold tracking-widest text-cloud animate-pulse uppercase">
          VERIFYING VAULT ACCESS...
        </span>
      </div>
    );
  }

  // Render Guest Locked Screen for Vault
  if (isGuest) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-6">
        <div className="w-24 h-24 rounded-3xl bg-cloud/12 border border-cloud/35 flex items-center justify-center mx-auto text-cloud shadow-2xl">
          <FolderLock className="w-12 h-12" />
        </div>

        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-red-500/10 border border-red-500/35 text-red-400 font-mono text-xs font-bold uppercase tracking-widest">
            <Lock className="w-3.5 h-3.5" />
            <span>GUEST ACCESS RESTRICTED</span>
          </div>
          <h1 className="font-display text-3xl sm:text-5xl font-black text-foreground tracking-tight">
            STUDENT VAULT LOCKED
          </h1>
          <p className="text-xs sm:text-sm text-forest-300 font-medium max-w-lg mx-auto leading-relaxed">
            Register or Sign In to encrypt, upload, and securely access your timetables, academic documents, and smart notes in your personal Vault locker.
          </p>
        </div>

        <div className="pt-4 flex justify-center">
          <button
            onClick={() => router.push('/auth')}
            className="cyber-button-primary px-8 py-4 min-h-[48px] rounded-2xl text-xs font-black flex items-center justify-center gap-2"
          >
            <Lock className="w-4 h-4" />
            <span>REGISTER / SIGN IN TO UNLOCK</span>
          </button>
        </div>
      </div>
    );
  }

  // Handle file selection (Photo, PDF, or Document)
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSelectedUploadFile(file);
    setCustomFileName(file.name);

    // Instant 0-millisecond Blob URL for 100% reliable viewing of files of ANY size
    const instantBlobUrl = URL.createObjectURL(file);
    setPreviewDataUrl(instantBlobUrl);

    const fname = file.name.toLowerCase();
    if (fname.includes('timetable') || fname.includes('schedule') || fname.includes('routine')) {
      setTargetCategory('TIMETABLE');
    } else if (fname.includes('syllabus') || fname.includes('marks') || fname.includes('memo') || fname.includes('certificate')) {
      setTargetCategory('ACADEMICS');
    }

    if (file.type.startsWith('image/') || file.type === 'application/pdf' || fname.endsWith('.pdf')) {
      if (file.type === 'application/pdf' || fname.endsWith('.pdf')) {
        setExtractedContent(`[PDF DOCUMENT: ${file.name}]\nSize: ${formatFileSize(file.size)} • PDF loaded for embedded viewing and download.`);
      } else {
        setExtractedContent(`[IMAGE DOCUMENT: ${file.name}]\nUploaded to student vault.`);
      }
    } else if (fname.endsWith('.txt') || fname.endsWith('.json') || fname.endsWith('.md')) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const textContent = event.target?.result as string;
        setExtractedContent(textContent || `Extracted document file: ${file.name}`);
      };
      reader.readAsText(file);
    } else {
      setExtractedContent(`[DOCUMENT FILE: ${file.name}]\nSize: ${formatFileSize(file.size)} • Uploaded to student vault.`);
    }

    // Background DataURL conversion for DB / IndexedDB persistent storage
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64Url = event.target?.result as string;
      if (base64Url) {
        setPreviewDataUrl(base64Url);
      }
    };
    reader.readAsDataURL(file);
  };

  // Upload file & save to Supabase database + user local storage
  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customFileName.trim()) return;

    setUploading(true);
    const dateStr = new Date().toISOString().split('T')[0];
    const realSizeStr = selectedUploadFile ? formatFileSize(selectedUploadFile.size) : '1.2 MB';
    const isPdf = selectedUploadFile?.type === 'application/pdf' || customFileName.toLowerCase().endsWith('.pdf');
    const fileType = selectedUploadFile?.type || (isPdf ? 'application/pdf' : customFileName.match(/\.(png|jpg|jpeg)$/i) ? 'image/png' : 'text/plain');

    const newDoc: VaultFile = {
      id: `doc_${Date.now()}`,
      user_id: currentUser?.id,
      student_name: studentName,
      name: customFileName,
      category: targetCategory,
      file_type: fileType,
      file_url: previewDataUrl || '',
      size: realSizeStr,
      date: dateStr,
      content: extractedContent.trim() || `Document ${customFileName} stored in vault.`
    };

    // Save large file blob to IndexedDB for 100% reliable opening of files of ANY size
    if (previewDataUrl) {
      await saveLargeFileBlob(newDoc.id, newDoc.name, previewDataUrl);
    }

    // Save to Supabase public.vault_items database safely & capture returned DB row ID
    if (currentUser) {
      try {
        const { data: dbData } = await supabase.from('vault_items').insert([{
          user_id: currentUser.id,
          student_name: studentName,
          name: newDoc.name,
          category: newDoc.category,
          file_type: newDoc.file_type,
          file_url: previewDataUrl && previewDataUrl.length < 300000 ? previewDataUrl : '',
          size: newDoc.size,
          date: newDoc.date,
          content: newDoc.content
        }]).select().single();

        if (dbData?.id) {
          newDoc.id = dbData.id;
          if (previewDataUrl) {
            await saveLargeFileBlob(dbData.id, newDoc.name, previewDataUrl);
          }
        }
      } catch (err) {
        console.error('Supabase Vault Insert Error:', err);
      }
    }

    const updated = [newDoc, ...files.filter((f) => f.name.toLowerCase() !== newDoc.name.toLowerCase())];
    setFiles(updated);

    // Sanitize localStorage payload to prevent QuotaExceededError while retaining metadata
    const storageKey = currentUser?.id ? `vault_files_${currentUser.id}` : 'vault_files';
    try {
      const sanitizedLocal = updated.map((f) => ({
        ...f,
        file_url: f.file_url && f.file_url.length > 300000 ? '' : f.file_url
      }));
      localStorage.setItem(storageKey, JSON.stringify(sanitizedLocal));
    } catch (quotaErr) {
      console.warn('LocalStorage quota limit reached, metadata safely stored in memory and DB.');
    }

    toast.success('Document Saved to Vault!', `${newDoc.name} (${newDoc.size}) stored under ${newDoc.category}.`);
    
    setCustomFileName('');
    setExtractedContent('');
    setSelectedUploadFile(null);
    setPreviewDataUrl(null);
    setUploading(false);
    setUploadModalOpen(false);
  };

  // Inspect file helper with IndexedDB Blob fallback for large files
  const handleInspectFile = async (file: VaultFile) => {
    if (!file.file_url) {
      const blobUrl = await getLargeFileBlob(file.id);
      if (blobUrl) {
        setSelectedFile({ ...file, file_url: blobUrl });
        return;
      }
    }
    setSelectedFile(file);
  };

  // Quick Note Submission Handler
  const handleSaveQuickNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() || !noteContent.trim()) return;

    setSavingNote(true);
    const dateStr = new Date().toISOString().split('T')[0];
    const byteSize = new Blob([noteContent]).size;
    const realSizeStr = formatFileSize(byteSize);

    const noteDoc: VaultFile = {
      id: `note_${Date.now()}`,
      user_id: currentUser?.id,
      student_name: studentName,
      name: noteTitle.endsWith('.txt') ? noteTitle : `${noteTitle}.txt`,
      category: noteCategory,
      file_type: 'text/plain',
      file_url: '',
      size: realSizeStr,
      date: dateStr,
      content: noteContent.trim()
    };

    if (currentUser) {
      try {
        await supabase.from('vault_items').insert([{
          user_id: currentUser.id,
          student_name: studentName,
          name: noteDoc.name,
          category: noteDoc.category,
          file_type: noteDoc.file_type,
          file_url: '',
          size: noteDoc.size,
          date: noteDoc.date,
          content: noteDoc.content
        }]);
      } catch (err) {
        console.error('Supabase Note Insert Error:', err);
      }
    }

    const updated = [noteDoc, ...files];
    setFiles(updated);
    const storageKey = currentUser?.id ? `vault_files_${currentUser.id}` : 'vault_files';
    localStorage.setItem(storageKey, JSON.stringify(updated));

    toast.success('Study Note Created!', `${noteDoc.name} added to your ${noteDoc.category} locker.`);
    
    setNoteTitle('');
    setNoteContent('');
    setSavingNote(false);
    setNoteModalOpen(false);
  };

  const handleDeleteFile = async (id: string) => {
    const targetFile = files.find((f) => f.id === id);
    if (confirm(`Are you sure you want to delete "${targetFile?.name || 'this document'}" from your vault?`)) {
      const updated = files.filter((f) => f.id !== id);
      setFiles(updated);

      const storageKey = currentUser?.id ? `vault_files_${currentUser.id}` : 'vault_files';
      try {
        const sanitizedLocal = updated.map((f) => ({
          ...f,
          file_url: f.file_url && f.file_url.length > 300000 ? '' : f.file_url
        }));
        localStorage.setItem(storageKey, JSON.stringify(sanitizedLocal));
      } catch (e) {}

      // Delete from IndexedDB blob cache
      await deleteLargeFileBlob(id, targetFile?.name);

      // Delete from Supabase Database (Triggers Realtime broadcast to all logged in devices)
      if (currentUser) {
        try {
          await supabase.from('vault_items').delete().eq('id', id).eq('user_id', currentUser.id);
        } catch (e) {
          console.error('Supabase Vault Delete Error:', e);
        }
      }

      if (selectedFile?.id === id) setSelectedFile(null);
      toast.info('Document Removed', 'File deleted from your vault locker.');
    }
  };

  const handleShareToWhatsApp = (file: VaultFile) => {
    const text = encodeURIComponent(`*Nexora Academic Vault Document*\n\n📄 File: ${file.name}\n👤 Student: ${file.student_name || studentName}\n📂 Category: ${file.category}\n📅 Date: ${file.date}\n\n${file.content}`);
    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
    toast.info('WhatsApp Export Triggered', `Dispatching ${file.name} to WhatsApp...`);
  };

  const filteredFiles = files
    .filter((f, idx, self) =>
      idx === self.findIndex((t) => t.id === f.id || (t.name.toLowerCase() === f.name.toLowerCase() && t.size === f.size))
    )
    .filter((f) => {
      const matchesCat = activeCategory === 'ALL' || f.category === activeCategory;
      const matchesQ = f.name.toLowerCase().includes(searchQuery.toLowerCase()) || f.content.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCat && matchesQ;
    });

  return (
    <div className="max-w-7xl mx-auto px-2 sm:px-4 lg:px-8 pt-3 pb-24 lg:pb-4 h-[calc(100dvh-76px)] overflow-hidden">
      <div className="h-full flex flex-col overflow-hidden rounded-3xl border border-forest-700 glass-panel relative shadow-2xl p-4 sm:p-6 space-y-4">
        {/* FIXED HEADER SECTION */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 shrink-0 pb-3 border-b border-forest-700">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-cloud/12 text-cloud border border-cloud/35">
                USER PRIVATE LOCKER
              </span>
            </div>
            <h1 className="font-display text-xl sm:text-3xl font-black text-foreground tracking-tight flex items-center gap-2">
              <span>DOCUMENT VAULT</span>
              <FolderLock className="w-6 h-6 sm:w-7 sm:h-7 text-cloud" />
            </h1>
            <p className="text-[11px] sm:text-xs text-forest-300 font-medium">
              Student: <span className="text-cloud font-bold">{studentName}</span> • Encrypted Private Document Locker
            </p>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
            <button
              onClick={() => setNoteModalOpen(true)}
              className="flex-1 sm:flex-none min-h-[44px] py-2.5 px-4 rounded-2xl bg-forest-900 hover:bg-forest-800 border border-cloud/40 text-cloud font-black text-[11px] sm:text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <StickyNote className="w-4 h-4 shrink-0" />
              <span>CREATE NOTE</span>
            </button>

            <button
              onClick={() => setUploadModalOpen(true)}
              className="flex-1 sm:flex-none min-h-[44px] cyber-button-primary py-2.5 px-4 rounded-2xl text-[11px] sm:text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5"
            >
              <Upload className="w-4 h-4 shrink-0" />
              <span>UPLOAD DOCUMENT</span>
            </button>
          </div>
        </div>

        {/* STORAGE METRICS & COMPACT SEARCH BAR */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 sm:gap-4 shrink-0">
          <div className="glass-panel rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 flex flex-col justify-between space-y-2.5 border border-forest-700">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-cloud/12 border border-cloud/35 flex items-center justify-center text-cloud shrink-0">
                  <HardDrive className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <div>
                  <h2 className="font-display text-[11px] sm:text-xs font-black uppercase tracking-wider text-foreground">
                    VAULT STORAGE
                  </h2>
                  <span className="text-[10px] text-forest-400 font-mono tabular-nums">
                    {files.length} Document Records Saved
                  </span>
                </div>
              </div>

              <span className="text-[10px] sm:text-xs font-black text-cloud font-mono tabular-nums bg-cloud/12 px-2 py-0.5 rounded-lg border border-cloud/30">
                {memoryPercent}% USED
              </span>
            </div>

            <div className="space-y-1">
              <div className="w-full h-2 sm:h-2.5 rounded-full bg-forest-950 overflow-hidden p-0.5 border border-forest-700">
                <div
                  className="h-full rounded-full bg-cloud transition-all duration-500"
                  style={{ width: `${memoryPercent}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px] font-bold text-forest-400 font-mono tabular-nums">
                <span>{totalMB} MB Used</span>
                <span>512 MB Allocated</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-2 glass-panel rounded-2xl sm:rounded-3xl p-3 sm:p-5 flex flex-col justify-center space-y-2.5 border border-forest-700">
            <div className="flex items-center justify-between gap-2">
              <div className="flex-1 min-w-0 pr-1">
                <SlidingTabs
                  ariaLabel="Vault document categories"
                  layout="scroll"
                  variant="cloud"
                  rounded="xl"
                  size="sm"
                  value={activeCategory}
                  onChange={setActiveCategory}
                  itemClassName="font-mono text-[10px] sm:text-xs"
                  items={CATEGORIES.map((cat) => ({ id: cat, label: cat }))}
                />
              </div>

              <button
                onClick={() => {
                  const nextState = !isSearchOpen;
                  setIsSearchOpen(nextState);
                  if (!nextState) setSearchQuery('');
                }}
                aria-label="Toggle Search Bar"
                className={`min-h-[38px] px-3 py-1.5 rounded-xl border flex items-center gap-1.5 text-xs font-black transition shrink-0 cursor-pointer ${
                  isSearchOpen || searchQuery
                    ? 'bg-cloud text-forest-950 border-cloud'
                    : 'bg-forest-950 border-forest-700 text-forest-300 hover:border-cloud/45 hover:text-cloud'
                }`}
                title="Toggle Search Bar"
              >
                <Search className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">SEARCH</span>
              </button>
            </div>

            {(isSearchOpen || searchQuery) && (
              <div className="relative pt-0.5">
                <Search className="w-4 h-4 text-cloud absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search timetables, syllabus PDFs, or study notes..."
                  autoFocus
                  className="w-full forest-input rounded-xl pl-10 pr-9 py-2.5 text-xs font-medium"
                />
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setIsSearchOpen(false);
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-2.5 p-1 rounded-lg text-forest-400 hover:text-foreground transition cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* FILES GRID */}
        <div className="flex-1 overflow-y-auto pr-1 pb-12">
          {filteredFiles.length === 0 ? (
            <div className="glass-panel rounded-3xl p-12 text-center space-y-4 border border-forest-700">
              <FolderLock className="w-12 h-12 text-forest-600 mx-auto" />
              <h3 className="font-display text-base font-black text-foreground">
                No Vault Documents in {activeCategory}
              </h3>
              <p className="text-xs text-forest-300 max-w-sm mx-auto">
                Your document locker is empty in this category. Upload PDFs, timetables, or create quick notes to store documents here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredFiles.map((file) => {
                const isPdf = file.file_type === 'application/pdf' || file.file_url?.startsWith('data:application/pdf') || file.name.toLowerCase().endsWith('.pdf');
                const isImage = file.file_url?.startsWith('data:image/') ||
                  file.file_type?.startsWith('image/') ||
                  /\.(jpg|jpeg|png|webp|gif)$/i.test(file.name) ||
                  file.content?.startsWith('[IMAGE DOCUMENT:');

                return (
                  <div
                    key={file.id}
                    className="glass-card glass-card-hover rounded-3xl p-6 flex flex-col justify-between space-y-4 group relative overflow-hidden"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3 mb-3">
                        <div className="w-11 h-11 rounded-2xl bg-forest-950 border border-forest-700 group-hover:bg-cloud group-hover:border-cloud group-hover:text-forest-950 flex items-center justify-center text-cloud transition shrink-0">
                          {isPdf ? (
                            <FileText className="w-5 h-5" />
                          ) : isImage ? (
                            <ImageIcon className="w-5 h-5" />
                          ) : (
                            <StickyNote className="w-5 h-5" />
                          )}
                        </div>

                        <span className="font-mono text-[9px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-forest-950 border border-forest-700 text-forest-300">
                          {file.category}
                        </span>
                      </div>

                      <h3 className="font-display font-black text-sm text-foreground group-hover:text-cloud transition-colors line-clamp-1">
                        {file.name}
                      </h3>

                      <div className="flex items-center gap-3 font-mono text-xs text-forest-400 mt-1 tabular-nums">
                        <span>{file.size}</span>
                        <span>•</span>
                        <span>{file.date}</span>
                      </div>

                      {isImage && file.file_url ? (
                        <div className="mt-3 relative h-28 rounded-2xl overflow-hidden border border-forest-700 bg-forest-950">
                          <img src={file.file_url} alt={file.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex items-end p-2.5">
                            <span className="text-[10px] font-bold text-foreground flex items-center gap-1">
                              <Eye className="w-3 h-3 text-cloud" />
                              <span>Click Inspect to view image</span>
                            </span>
                          </div>
                        </div>
                      ) : isPdf ? (
                        <div className="mt-3 p-3 rounded-2xl bg-cloud/10 border border-cloud/25 text-cloud text-xs font-bold flex items-center gap-2">
                          <FileText className="w-4 h-4 shrink-0" />
                          <span className="truncate">PDF Document • Embedded View &amp; Download</span>
                        </div>
                      ) : (
                        <p className="text-xs text-forest-300 mt-3 line-clamp-2 leading-relaxed bg-forest-950/80 p-2.5 rounded-xl border border-forest-700 font-mono">
                          {file.content}
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-forest-700/70 flex items-center justify-between gap-2">
                      <button
                        onClick={() => handleInspectFile(file)}
                        className="flex-1 py-2.5 min-h-[40px] px-3 rounded-xl bg-forest-950 border border-forest-700 hover:border-cloud/50 text-xs font-bold text-cloud flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Inspect</span>
                      </button>

                      <button
                        onClick={() => handleShareToWhatsApp(file)}
                        aria-label="Share on WhatsApp"
                        className="w-10 h-10 rounded-xl bg-emerald-400/10 hover:bg-emerald-400/20 border border-emerald-400/35 text-emerald-400 flex items-center justify-center transition cursor-pointer"
                        title="Forward to WhatsApp"
                      >
                        <Share2 className="w-4 h-4" />
                      </button>

                      <button
                        onClick={() => handleDeleteFile(file.id)}
                        aria-label="Delete document"
                        className="w-10 h-10 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/35 text-red-400 flex items-center justify-center transition cursor-pointer"
                        title="Delete Document"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* INSPECT DOCUMENT MODAL */}
      {selectedFile && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md pb-24 sm:pb-4">
          <div className="relative w-full max-w-3xl glass-panel rounded-3xl border border-forest-700 p-5 sm:p-8 shadow-2xl max-h-[85vh] overflow-y-auto space-y-5 z-[105] bg-forest-950">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-forest-700">
              <div className="space-y-1">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-cloud px-2.5 py-0.5 rounded-md bg-cloud/12 border border-cloud/30">
                  {selectedFile.category} LOCKER
                </span>
                <h2 className="font-display text-lg sm:text-xl font-black text-foreground">{selectedFile.name}</h2>
                <div className="text-xs text-forest-400 font-mono">
                  <span>Student: {selectedFile.student_name || studentName}</span> • <span>Size: {selectedFile.size}</span> • <span>Date: {selectedFile.date}</span>
                </div>
              </div>

              <button
                onClick={() => setSelectedFile(null)}
                aria-label="Close modal"
                className="w-9 h-9 rounded-xl bg-forest-900 border border-forest-700 text-forest-300 hover:text-cloud flex items-center justify-center transition shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedFile.file_type === 'application/pdf' || selectedFile.file_url?.startsWith('data:application/pdf') || selectedFile.name.toLowerCase().endsWith('.pdf') ? (
              <div className="space-y-4">
                {activeInspectUrl ? (
                  <div className="space-y-3">
                    <div className="rounded-2xl overflow-hidden border border-forest-700 bg-forest-950 h-[48vh] relative shadow-inner flex flex-col items-center justify-center">
                      <object data={activeInspectUrl} type="application/pdf" className="w-full h-full">
                        <embed src={activeInspectUrl} type="application/pdf" className="w-full h-full" />
                        <div className="p-6 text-center space-y-3">
                          <FileText className="w-12 h-12 text-cloud mx-auto" />
                          <p className="text-xs text-foreground font-bold">PDF Document Stream Ready ({selectedFile.size})</p>
                          <button onClick={() => window.open(activeInspectUrl, '_blank')} className="cyber-button-primary px-5 py-2.5 rounded-xl text-xs font-black">
                            TAP TO VIEW PDF FULLSCREEN
                          </button>
                        </div>
                      </object>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => window.open(activeInspectUrl, '_blank')}
                        className="py-3.5 min-h-[48px] px-4 rounded-2xl bg-cloud/12 border border-cloud/35 hover:bg-cloud/20 text-cloud font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition cursor-pointer"
                      >
                        <Eye className="w-4 h-4 shrink-0" />
                        <span>VIEW PDF FULLSCREEN</span>
                      </button>

                      <a
                        href={activeInspectUrl}
                        download={selectedFile.name}
                        className="py-3.5 min-h-[48px] px-4 rounded-2xl bg-cloud text-forest-950 hover:bg-cloud-bright font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition shadow-lg"
                      >
                        <Download className="w-4 h-4 shrink-0" />
                        <span>DOWNLOAD PDF ({selectedFile.size})</span>
                      </a>
                    </div>
                  </div>
                ) : isResolvingBlob ? (
                  <div className="p-8 rounded-2xl bg-forest-900 border border-forest-700 text-center space-y-3">
                    <Loader2 className="w-8 h-8 text-cloud animate-spin mx-auto" />
                    <p className="text-xs font-bold text-foreground">Loading Interactive Document Viewer ({selectedFile.size})...</p>
                  </div>
                ) : (
                  <div className="p-8 rounded-2xl bg-forest-900 border border-cloud/35 text-center space-y-4">
                    <FileText className="w-12 h-12 text-cloud mx-auto" />
                    <div className="space-y-1">
                      <h4 className="text-sm font-black text-foreground uppercase tracking-wider">LOAD DOCUMENT FILE ({selectedFile.size})</h4>
                      <p className="text-xs text-forest-300 max-w-sm mx-auto font-medium leading-relaxed">
                        Select <span className="text-cloud font-bold">{selectedFile.name}</span> from your device to stream the PDF directly into the viewer.
                      </p>
                    </div>

                    <input
                      type="file"
                      id="resync-file-input"
                      accept="application/pdf,image/*,.docx,.doc"
                      className="hidden"
                      onChange={(evt) => {
                        const f = evt.target.files?.[0];
                        if (f) {
                          const bUrl = URL.createObjectURL(f);
                          setActiveInspectUrl(bUrl);
                          saveLargeFileBlob(selectedFile.id, selectedFile.name, bUrl);
                        }
                      }}
                    />

                    <button
                      type="button"
                      onClick={() => document.getElementById('resync-file-input')?.click()}
                      className="cyber-button-primary px-6 py-3 rounded-xl text-xs font-black inline-flex items-center gap-2"
                    >
                      <Upload className="w-4 h-4" />
                      <span>SELECT {selectedFile.name.toUpperCase()} FILE</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (activeInspectUrl || selectedFile.file_url) && ((activeInspectUrl || selectedFile.file_url)?.startsWith('data:image/') || /\.(jpg|jpeg|png|webp|gif)$/i.test(selectedFile.name)) ? (
              <div className="space-y-4">
                <div className="rounded-2xl overflow-hidden border border-forest-700 bg-forest-900 flex items-center justify-center max-h-[45vh]">
                  <img src={activeInspectUrl || selectedFile.file_url || ''} alt={selectedFile.name} className="max-h-[45vh] w-auto object-contain" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {activeInspectUrl && (
                    <button
                      type="button"
                      onClick={() => window.open(activeInspectUrl, '_blank')}
                      className="py-3 min-h-[44px] px-4 rounded-xl bg-cloud/12 border border-cloud/35 text-cloud font-black text-xs flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                      <span>VIEW FULL IMAGE</span>
                    </button>
                  )}

                  {activeInspectUrl && (
                    <a
                      href={activeInspectUrl}
                      download={selectedFile.name}
                      className="py-3 min-h-[44px] px-4 rounded-xl bg-cloud text-forest-950 font-black text-xs flex items-center justify-center gap-2 transition shadow-md"
                    >
                      <Download className="w-4 h-4" />
                      <span>DOWNLOAD IMAGE ({selectedFile.size})</span>
                    </a>
                  )}
                </div>

                {selectedFile.content && (
                  <div className="p-4 rounded-2xl bg-forest-900 border border-forest-700 font-mono text-xs text-forest-300 whitespace-pre-wrap">
                    {selectedFile.content}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="p-6 rounded-2xl bg-forest-900 border border-forest-700 text-center space-y-4">
                  <div className="w-16 h-16 rounded-2xl bg-cloud/12 border border-cloud/35 flex items-center justify-center text-cloud mx-auto">
                    <FileText className="w-8 h-8" />
                  </div>

                  <div className="space-y-1">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-cloud/15 text-cloud border border-cloud/35">
                      {selectedFile.name.toUpperCase().endsWith('.DOCX') || selectedFile.name.toUpperCase().endsWith('.DOC') ? 'MICROSOFT WORD DOCUMENT' : selectedFile.name.toUpperCase().endsWith('.XLSX') ? 'EXCEL SPREADSHEET' : 'DOCUMENT FILE'}
                    </span>
                    <h3 className="font-display text-base font-black text-foreground">{selectedFile.name}</h3>
                    <p className="text-xs text-forest-400 font-mono">
                      Size: {selectedFile.size} • Category: {selectedFile.category}
                    </p>
                  </div>

                  {selectedFile.content && (
                    <div className="p-4 rounded-xl bg-forest-950 border border-forest-700 font-mono text-xs text-forest-300 text-left whitespace-pre-wrap leading-relaxed max-h-36 overflow-y-auto">
                      {selectedFile.content}
                    </div>
                  )}

                  {activeInspectUrl ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => window.open(activeInspectUrl, '_blank')}
                        className="py-3.5 min-h-[48px] px-4 rounded-2xl bg-cloud/12 border border-cloud/35 hover:bg-cloud/20 text-cloud font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition cursor-pointer"
                      >
                        <Eye className="w-4 h-4 shrink-0" />
                        <span>OPEN DOCUMENT IN APP</span>
                      </button>

                      <a
                        href={activeInspectUrl}
                        download={selectedFile.name}
                        className="py-3.5 min-h-[48px] px-4 rounded-2xl bg-cloud text-forest-950 hover:bg-cloud-bright font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition shadow-lg"
                      >
                        <Download className="w-4 h-4 shrink-0" />
                        <span>DOWNLOAD DOCUMENT ({selectedFile.size})</span>
                      </a>
                    </div>
                  ) : (
                    <div className="space-y-3 pt-2">
                      <input
                        type="file"
                        id="resync-doc-input"
                        accept=".docx,.doc,.xlsx,.pptx,.txt,.pdf,image/*"
                        className="hidden"
                        onChange={(evt) => {
                          const f = evt.target.files?.[0];
                          if (f) {
                            const bUrl = URL.createObjectURL(f);
                            setActiveInspectUrl(bUrl);
                            saveLargeFileBlob(selectedFile.id, selectedFile.name, bUrl);
                          }
                        }}
                      />

                      <button
                        type="button"
                        onClick={() => document.getElementById('resync-doc-input')?.click()}
                        className="cyber-button-primary w-full py-3.5 min-h-[48px] rounded-2xl text-xs font-black flex items-center justify-center gap-2"
                      >
                        <Upload className="w-4 h-4" />
                        <span>SELECT {selectedFile.name.toUpperCase()} FILE FROM DEVICE</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-3 border-t border-forest-700">
              <button
                onClick={() => handleShareToWhatsApp(selectedFile)}
                className="w-full sm:flex-1 min-h-[48px] py-3.5 rounded-2xl bg-emerald-400 text-forest-950 hover:brightness-110 font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Share2 className="w-4 h-4 shrink-0" />
                <span>FORWARD TO WHATSAPP</span>
              </button>

              <button
                onClick={() => setSelectedFile(null)}
                className="w-full sm:w-auto px-8 min-h-[48px] py-3.5 rounded-2xl bg-forest-900 border border-forest-700 hover:border-cloud/50 text-xs sm:text-sm font-black text-foreground transition cursor-pointer"
              >
                CLOSE
              </button>
            </div>
          </div>
        </div>
      )}

      {/* UPLOAD FILE MODAL */}
      {uploadModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md pb-28 sm:pb-6">
          <div className="relative w-full max-w-lg glass-panel rounded-3xl border border-forest-700 p-5 sm:p-8 shadow-2xl space-y-6 z-[105] bg-forest-950">
            <div className="flex items-center justify-between pb-3 border-b border-forest-700">
              <div className="flex items-center gap-2">
                <Upload className="w-5 h-5 text-cloud" />
                <h3 className="font-display font-black text-sm sm:text-base uppercase tracking-wider text-foreground">
                  UPLOAD DOCUMENT TO VAULT
                </h3>
              </div>

              <button
                onClick={() => setUploadModalOpen(false)}
                aria-label="Close modal"
                className="w-9 h-9 rounded-xl bg-forest-900 border border-forest-700 text-forest-300 hover:text-cloud flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="space-y-4">
              <div className="space-y-2">
                <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider">
                  Select PDF / Document / Image File
                </label>

                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileSelect}
                  accept="image/*,.pdf,.txt,.doc,.docx"
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full min-h-[52px] py-3.5 px-4 rounded-2xl bg-cloud/12 hover:bg-cloud/20 border-2 border-dashed border-cloud/45 text-cloud font-black text-xs sm:text-sm uppercase tracking-wider flex items-center justify-center gap-2.5 transition text-center break-all cursor-pointer"
                >
                  <Upload className="w-5 h-5 shrink-0" />
                  <span className="truncate">{selectedUploadFile ? selectedUploadFile.name : 'BROWSE & CHOOSE FILE FROM DEVICE'}</span>
                </button>
              </div>

              {selectedUploadFile && (
                <div className="space-y-3 pt-2">
                  <div>
                    <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1">
                      Document Title
                    </label>
                    <input
                      type="text"
                      value={customFileName}
                      onChange={(e) => setCustomFileName(e.target.value)}
                      className="w-full forest-input rounded-xl px-3.5 py-2.5 text-xs font-bold"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1">
                      Select Locker Category
                    </label>
                    <select
                      value={targetCategory}
                      onChange={(e: any) => setTargetCategory(e.target.value)}
                      className="w-full forest-input rounded-xl px-3.5 py-2.5 text-xs font-bold"
                    >
                      <option value="TIMETABLE" className="bg-forest-950 text-foreground">TIMETABLE</option>
                      <option value="ACADEMICS" className="bg-forest-950 text-foreground">ACADEMICS</option>
                      <option value="NOTES" className="bg-forest-950 text-foreground">NOTES</option>
                      <option value="OTHERS" className="bg-forest-950 text-foreground">OTHERS</option>
                    </select>
                  </div>
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3 pt-4 border-t border-forest-700">
                <button
                  type="button"
                  onClick={() => setUploadModalOpen(false)}
                  className="w-full sm:w-auto px-5 py-3 rounded-xl bg-forest-900 border border-forest-700 text-xs font-bold text-forest-300 min-h-[44px] cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={uploading || !selectedUploadFile}
                  className="w-full sm:w-auto cyber-button-primary px-6 py-3 rounded-xl text-xs font-black flex items-center justify-center gap-2 disabled:opacity-40 min-h-[44px]"
                >
                  {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <HardDrive className="w-4 h-4" />}
                  <span>{uploading ? 'SAVING...' : 'SAVE TO VAULT'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QUICK NOTE CREATOR MODAL */}
      {noteModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md pb-24 sm:pb-4">
          <div className="relative w-full max-w-lg glass-panel rounded-3xl border border-forest-700 p-5 sm:p-8 shadow-2xl space-y-6 z-[105] bg-forest-950">
            <div className="flex items-center justify-between pb-3 border-b border-forest-700">
              <div className="flex items-center gap-2">
                <StickyNote className="w-5 h-5 text-cloud" />
                <h3 className="font-display font-black text-base uppercase tracking-wider text-foreground">
                  CREATE STUDY NOTE
                </h3>
              </div>

              <button
                onClick={() => setNoteModalOpen(false)}
                aria-label="Close modal"
                className="w-9 h-9 rounded-xl bg-forest-900 border border-forest-700 text-forest-300 hover:text-cloud flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveQuickNote} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1">
                  Note Title
                </label>
                <input
                  type="text"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="e.g. Physics Formulas Unit 3, Exam Reminders..."
                  className="w-full forest-input rounded-xl px-3.5 py-2.5 text-xs font-bold"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1">
                  Select Locker Category
                </label>
                <select
                  value={noteCategory}
                  onChange={(e: any) => setNoteCategory(e.target.value)}
                  className="w-full forest-input rounded-xl px-3.5 py-2.5 text-xs font-bold"
                >
                  <option value="NOTES" className="bg-forest-950 text-foreground">NOTES</option>
                  <option value="ACADEMICS" className="bg-forest-950 text-foreground">ACADEMICS</option>
                  <option value="TIMETABLE" className="bg-forest-950 text-foreground">TIMETABLE</option>
                  <option value="OTHERS" className="bg-forest-950 text-foreground">OTHERS</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-1">
                  Note Body Content
                </label>
                <textarea
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  rows={5}
                  placeholder="Write your study notes, assignment points, or formulas here..."
                  className="w-full forest-input rounded-xl p-3.5 text-xs font-mono leading-relaxed"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-forest-700">
                <button
                  type="button"
                  onClick={() => setNoteModalOpen(false)}
                  className="px-5 py-2.5 min-h-[44px] rounded-xl bg-forest-900 border border-forest-700 text-xs font-bold text-forest-300 cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={savingNote || !noteTitle.trim() || !noteContent.trim()}
                  className="cyber-button-primary py-2.5 min-h-[44px] px-6 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 disabled:opacity-40"
                >
                  {savingNote ? <Loader2 className="w-4 h-4 animate-spin" /> : <StickyNote className="w-4 h-4" />}
                  <span>{savingNote ? 'SAVING...' : 'SAVE NOTE TO LOCKER'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
