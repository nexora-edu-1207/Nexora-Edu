'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { 
  Sparkles, 
  Send, 
  Bot, 
  User, 
  Loader2,
  Trash2,
  Copy,
  Check,
  Plus,
  MessageSquare,
  Paperclip,
  Image as ImageIcon,
  X,
  Brain
} from 'lucide-react';
import { AI_SUGGESTIONS } from '@/lib/data';
import { supabase } from '@/lib/supabase';
import { useCyberToast } from '@/components/CyberToast';

interface Message {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  imageUrl?: string;
  timestamp: string;
}

interface ChatThread {
  id: string;
  title: string;
  updatedAt: string;
  messages: Message[];
}

const renderFormattedText = (text: string, isUser: boolean = false) => {
  if (!text) return null;

  const cleanText = text
    .replace(/\*\*\*/g, '')
    .replace(/\*\*/g, '')
    .replace(/\*/g, '')
    .replace(/^#{1,6}\s+/gm, '');

  const textWithNewlines = cleanText
    .replace(/([^\n])\s*•/g, '$1\n•')
    .replace(/([^\n])\s*(\d+\.)/g, '$1\n$2');

  const lines = textWithNewlines.split('\n').filter((l) => l.trim() !== '');

  return lines.map((line, lineIdx) => {
    const trimmedLine = line.trim();
    const isTitle = lineIdx === 0 && trimmedLine.length < 65 && !trimmedLine.startsWith('•') && !trimmedLine.match(/^\d+\./) && !trimmedLine.includes(':');

    if (isTitle) {
      return (
        <div key={lineIdx} className="text-cloud font-display font-black text-sm sm:text-base tracking-wide pb-1 mb-2 border-b border-cloud/25">
          {trimmedLine}
        </div>
      );
    }

    const colonIndex = trimmedLine.indexOf(':');
    if (colonIndex !== -1 && colonIndex < 45) {
      const rawLabel = trimmedLine.substring(0, colonIndex + 1);
      const rawBody = trimmedLine.substring(colonIndex + 1).trim();
      const hasBullet = rawLabel.startsWith('•') || rawLabel.match(/^\d+\./);
      const label = hasBullet ? rawLabel : `• ${rawLabel}`;

      return (
        <div key={lineIdx} className="mb-1.5 leading-relaxed">
          <span className="text-cloud font-bold mr-1.5">{label}</span>
          {rawBody && (
            <span className="text-foreground font-medium">
              {rawBody}
            </span>
          )}
        </div>
      );
    }

    const hasBullet = trimmedLine.startsWith('•') || trimmedLine.match(/^\d+\./);
    const lineWithBullet = hasBullet ? trimmedLine : `• ${trimmedLine}`;

    return (
      <div key={lineIdx} className="mb-1.5 leading-relaxed text-foreground font-medium">
        {lineWithBullet}
      </div>
    );
  });
};

export default function AiClient() {
  const router = useRouter();
  const toast = useCyberToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [loading, setLoading] = useState(true);
  const [isGuest, setIsGuest] = useState(false);
  const [guestCount, setGuestCount] = useState(0);

  // Chat History Left Side Panel State
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string>('');

  // Active Chat State
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [attachedFileName, setAttachedFileName] = useState<string | null>(null);
  const [isTyping, setIsTyping] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  // Authenticated User State
  const [currentUser, setCurrentUser] = useState<any>(null);

  // Sync threads from Supabase database (Authoritative Source of Truth per Email Account)
  const fetchSavedThreads = async (userId: string) => {
    const storageKey = `nexus_chat_threads_${userId}`;
    let fetchedThreads: ChatThread[] = [];

    try {
      // Primary Attempt: Try nexus_chat_threads table
      const { data: dbData, error: dbErr } = await supabase
        .from('nexus_chat_threads')
        .select('*')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false });

      if (!dbErr && dbData !== null && dbData.length > 0) {
        fetchedThreads = dbData.map((item: any) => ({
          id: item.id,
          title: item.title,
          updatedAt: item.updated_at ? new Date(item.updated_at).toLocaleDateString([], { month: 'short', day: 'numeric' }) : new Date().toLocaleDateString([], { month: 'short', day: 'numeric' }),
          messages: typeof item.messages === 'string' ? JSON.parse(item.messages) : (item.messages || [])
        }));
      } else {
        // Fallback Attempt: Try vault_items table with category 'NEXUS_AI_THREAD'
        const { data: vaultData, error: vaultErr } = await supabase
          .from('vault_items')
          .select('*')
          .eq('user_id', userId)
          .eq('category', 'NEXUS_AI_THREAD')
          .order('created_at', { ascending: false });

        if (!vaultErr && vaultData !== null && vaultData.length > 0) {
          fetchedThreads = vaultData.map((item: any) => ({
            id: item.id,
            title: item.name,
            updatedAt: item.date || new Date().toLocaleDateString([], { month: 'short', day: 'numeric' }),
            messages: item.content ? JSON.parse(item.content) : []
          }));
        }
      }

      if (fetchedThreads.length > 0) {
        setThreads(fetchedThreads);
        try {
          localStorage.setItem(storageKey, JSON.stringify(fetchedThreads));
        } catch (e) {}

        // Update active thread messages if active thread exists
        setActiveThreadId((prevActive) => {
          const match = fetchedThreads.find((t) => t.id === prevActive);
          if (match) {
            setMessages(match.messages);
            return prevActive;
          } else {
            setMessages(fetchedThreads[0].messages);
            return fetchedThreads[0].id;
          }
        });
        return fetchedThreads;
      }
    } catch (e) {
      console.error('Nexus AI Threads Fetch Error:', e);
    }

    // Fallback to local storage if offline or DB query returned no threads
    const stored = localStorage.getItem(storageKey);
    if (stored) {
      try {
        const parsed: ChatThread[] = JSON.parse(stored);
        if (parsed.length > 0) {
          setThreads(parsed);
          setActiveThreadId((prevActive) => {
            const match = parsed.find((t) => t.id === prevActive);
            if (match) {
              setMessages(match.messages);
              return prevActive;
            } else {
              setMessages(parsed[0].messages);
              return parsed[0].id;
            }
          });
          return parsed;
        }
      } catch (e) {}
    }

    return [];
  };

  const saveThreadsToStorage = async (updatedThreads: ChatThread[], targetUser?: any) => {
    setThreads(updatedThreads);
    const userToUse = targetUser || currentUser;
    const storageKey = userToUse ? `nexus_chat_threads_${userToUse.id}` : 'nexus_chat_threads_guest';
    
    // Update local storage
    try {
      localStorage.setItem(storageKey, JSON.stringify(updatedThreads));
    } catch (e) {}

    // Save active/updated threads to Supabase DB if user is logged in
    if (userToUse) {
      for (const thread of updatedThreads) {
        try {
          // Primary Attempt: Save to nexus_chat_threads table
          const { error } = await supabase.from('nexus_chat_threads').upsert({
            id: thread.id,
            user_id: userToUse.id,
            title: thread.title,
            messages: thread.messages,
            updated_at: new Date().toISOString()
          });

          if (error) {
            // Fallback Attempt: Save to vault_items table with category 'NEXUS_AI_THREAD'
            await supabase.from('vault_items').upsert({
              id: thread.id,
              user_id: userToUse.id,
              name: thread.title,
              category: 'NEXUS_AI_THREAD',
              file_type: 'application/json',
              size: `${thread.messages.length} msgs`,
              date: new Date().toISOString().split('T')[0],
              content: JSON.stringify(thread.messages)
            });
          }
        } catch (e) {}
      }
    }
  };

  const createNewThread = (targetUser?: any) => {
    const userToUse = targetUser || currentUser;
    const newId = `thread_${Date.now()}`;
    const initialMsg: Message = {
      id: 'm-init',
      sender: 'ai',
      text: "Nexus AI Copilot\n\n• Overview: I am Nexus AI, your dedicated academic, business & career guidance copilot.\n• Multi-Modal OCR: Upload handwritten notes, math formulas, circuit diagrams, or document scans for instant decoding and solutions.",
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    const newThread: ChatThread = {
      id: newId,
      title: 'New Chat Session',
      updatedAt: new Date().toLocaleDateString([], { month: 'short', day: 'numeric' }),
      messages: [initialMsg]
    };

    setThreads((prevThreads) => {
      const updated = [newThread, ...prevThreads.filter((t) => t.id !== newId)];
      saveThreadsToStorage(updated, userToUse);
      return updated;
    });

    setActiveThreadId(newId);
    setMessages([initialMsg]);
  };

  const switchThread = (threadId: string) => {
    const target = threads.find((t) => t.id === threadId);
    if (target) {
      setActiveThreadId(threadId);
      setMessages(target.messages);
    }
  };

  const deleteThread = async (threadId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = threads.filter((t) => t.id !== threadId);
    setThreads(updated);
    
    const userToUse = currentUser;
    const storageKey = userToUse ? `nexus_chat_threads_${userToUse.id}` : 'nexus_chat_threads_guest';
    try {
      localStorage.setItem(storageKey, JSON.stringify(updated));
    } catch (e) {}

    // Purge thread from Supabase Database (Triggers Realtime broadcast to all logged-in devices)
    if (userToUse) {
      try {
        await supabase.from('nexus_chat_threads').delete().eq('id', threadId).eq('user_id', userToUse.id);
        await supabase.from('vault_items').delete().eq('id', threadId).eq('user_id', userToUse.id);
      } catch (err) {}
    }

    if (updated.length === 0) {
      createNewThread(userToUse);
    } else {
      if (activeThreadId === threadId) {
        setActiveThreadId(updated[0].id);
        setMessages(updated[0].messages);
      }
    }
    toast.info('Chat Session Removed', 'Conversation history thread deleted across your synced devices.');
  };

  // Initial Auth & Supabase Database Realtime Threads Sync
  useEffect(() => {
    let realtimeChannel: any = null;

    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        setIsGuest(false);
        setCurrentUser(user);

        fetchSavedThreads(user.id).then((loaded) => {
          if (!loaded || loaded.length === 0) {
            createNewThread(user);
          }
          setLoading(false);
        });

        // Supabase Realtime channel for instant cross-device sync (PC <-> Mobile)
        realtimeChannel = supabase
          .channel(`nexus_ai_realtime_${user.id}`)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'nexus_chat_threads',
              filter: `user_id=eq.${user.id}`
            },
            () => {
              fetchSavedThreads(user.id);
            }
          )
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'vault_items',
              filter: `user_id=eq.${user.id}`
            },
            () => {
              fetchSavedThreads(user.id);
            }
          )
          .subscribe();

      } else if (localStorage.getItem('nexoraGuestMode') === 'true') {
        setIsGuest(true);
        const count = parseInt(localStorage.getItem('nexoraGuestAiChatCount') || '0', 10);
        setGuestCount(count);
        fetchSavedThreads('guest').then((loaded) => {
          if (!loaded || loaded.length === 0) {
            createNewThread();
          }
          setLoading(false);
        });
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

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

  // Handle File / Handwritten Note Image Upload
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setAttachedFileName(file.name);

    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const base64Url = event.target?.result as string;
        setAttachedImage(base64Url);
        toast.success('Image Attached', `Loaded ${file.name} for handwritten OCR decoding.`);
      };
      reader.readAsDataURL(file);
    } else {
      const reader = new FileReader();
      reader.onload = (event) => {
        const textContent = event.target?.result as string;
        setInputText((prev) => (prev ? `${prev}\n\n[ATTACHED FILE: ${file.name}]\n${textContent}` : `[ATTACHED FILE: ${file.name}]\n${textContent}`));
        toast.success('Document Attached', `Extracted text from ${file.name}.`);
      };
      reader.readAsText(file);
    }
  };

  const handleSendMessage = async (textToSend?: string) => {
    const query = textToSend || inputText;
    if ((!query || !query.trim()) && !attachedImage) return;

    if (isGuest) {
      if (guestCount >= 3) {
        toast.error('Guest AI Limit Reached', 'Guest accounts are limited to 3 AI queries. Please register or sign in to continue.');
        return;
      }
      const newCount = guestCount + 1;
      setGuestCount(newCount);
      localStorage.setItem('nexoraGuestAiChatCount', newCount.toString());
    }

    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userMsg: Message = {
      id: Math.random().toString(),
      sender: 'user',
      text: query.trim() || 'Inspect and decode attached handwritten note/document:',
      imageUrl: attachedImage || undefined,
      timestamp: timeStr
    };

    const updatedMessages = [...messages, userMsg];
    setMessages(updatedMessages);
    setInputText('');
    setAttachedImage(null);
    setAttachedFileName(null);
    setIsTyping(true);

    // Update thread title if first user message
    let updatedTitle = 'Chat Session';
    const currentThread = threads.find((t) => t.id === activeThreadId);
    if (currentThread && currentThread.messages.length <= 2) {
      updatedTitle = (query.trim() || attachedFileName || 'Handwritten OCR Query').slice(0, 24);
    }

    try {
      const apiPayload = updatedMessages.map((m) => ({
        sender: m.sender,
        text: m.text,
        imageUrl: m.imageUrl
      }));

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: apiPayload })
      });

      if (!res.ok) {
        throw new Error('AI Service temporary unavailability');
      }

      const data = await res.json();
      const aiReplyText = data.reply || 'I processed your query. Please try asking again.';

      const aiMsg: Message = {
        id: Math.random().toString(),
        sender: 'ai',
        text: aiReplyText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };

      const finalMessages = [...updatedMessages, aiMsg];
      setMessages(finalMessages);

      // Persist to threads
      const updatedThreads = threads.map((t) => {
        if (t.id === activeThreadId) {
          return {
            ...t,
            title: updatedTitle !== 'Chat Session' ? updatedTitle : t.title,
            updatedAt: new Date().toLocaleDateString([], { month: 'short', day: 'numeric' }),
            messages: finalMessages
          };
        }
        return t;
      });

      saveThreadsToStorage(updatedThreads);
    } catch (err: any) {
      console.error(err);
      const fallbackMsg: Message = {
        id: Math.random().toString(),
        sender: 'ai',
        text: "Nexus AI Copilot\n\n• Status: Service Reconnecting\n• Note: Our neural AI gateway is experiencing high traffic. Please re-send your query.",
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setMessages((prev) => [...prev, fallbackMsg]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleCopyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast.success('Copied to Clipboard', 'Text copied successfully.');
    setTimeout(() => setCopiedId(null), 2000);
  };

  if (loading) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center">
        <div className="w-12 h-12 rounded-2xl border-2 border-cloud border-t-transparent animate-spin mb-4" />
        <span className="font-mono text-xs font-bold tracking-widest text-cloud animate-pulse uppercase">
          INITIALIZING NEXUS AI AGENT...
        </span>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-2 sm:px-4 lg:px-8 pt-3 pb-24 lg:pb-4 h-[calc(100dvh-76px)] overflow-hidden">
      <div className="h-full flex flex-row overflow-hidden rounded-3xl border border-forest-700 glass-panel relative shadow-2xl">
        {sidebarOpen && (
          <div
            onClick={() => setSidebarOpen(false)}
            className="md:hidden fixed inset-0 bg-black/75 backdrop-blur-sm z-30"
          />
        )}

        {/* LEFT CHAT SIDEBAR */}
        <aside
          className={`fixed md:relative inset-y-0 left-0 z-40 w-64 bg-forest-950 border-r border-forest-700 flex flex-col transition-transform duration-300 ease-in-out shrink-0 ${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
          }`}
        >
          <div className="p-3 border-b border-forest-700 flex items-center gap-2 shrink-0">
            <button
              onClick={() => {
                createNewThread();
                if (typeof window !== 'undefined' && window.innerWidth < 768) {
                  setSidebarOpen(false);
                }
              }}
              className="flex-1 py-2.5 min-h-[44px] px-3 rounded-xl bg-cloud/12 border border-cloud/35 hover:bg-cloud hover:text-forest-950 text-xs font-black text-cloud flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>NEW CHAT</span>
            </button>

            <button
              onClick={() => setSidebarOpen(false)}
              aria-label="Close sidebar"
              className="md:hidden w-10 h-10 rounded-lg bg-forest-900 border border-forest-700 flex items-center justify-center text-forest-300 hover:text-foreground"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            <span className="px-3 py-1.5 font-mono text-[10px] font-bold uppercase text-forest-400 tracking-wider block">
              CHAT HISTORY
            </span>

            {threads.map((t) => (
              <div
                key={t.id}
                onClick={() => {
                  switchThread(t.id);
                  if (typeof window !== 'undefined' && window.innerWidth < 768) {
                    setSidebarOpen(false);
                  }
                }}
                className={`group flex items-center justify-between p-2.5 min-h-[42px] rounded-xl cursor-pointer text-xs font-bold transition-all ${
                  activeThreadId === t.id
                    ? 'bg-cloud/15 text-cloud border border-cloud/40'
                    : 'text-forest-300 hover:bg-forest-850 hover:text-foreground'
                }`}
              >
                <div className="flex items-center gap-2 overflow-hidden">
                  <MessageSquare className="w-3.5 h-3.5 shrink-0 text-cloud" />
                  <span className="truncate">{t.title}</span>
                </div>

                <button
                  onClick={(e) => deleteThread(t.id, e)}
                  aria-label="Delete thread"
                  className="opacity-0 group-hover:opacity-100 text-forest-400 hover:text-red-400 transition p-1 cursor-pointer"
                  title="Delete Thread"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          {isGuest && (
            <div className="p-3 border-t border-forest-700 bg-cloud/10 text-cloud font-mono text-[10px] font-bold shrink-0">
              <span>Guest Queries: {guestCount} / 3 used</span>
            </div>
          )}
        </aside>

        {/* RIGHT MAIN CHAT WORKSPACE */}
        <main className="flex-1 flex flex-col h-full min-w-0 bg-forest-900/50 relative overflow-hidden">
          <header className="p-3 sm:p-4 border-b border-forest-700 flex items-center justify-between bg-forest-950/75 backdrop-blur-md shrink-0">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSidebarOpen(!sidebarOpen)}
                aria-label="Toggle history panel"
                className="w-10 h-10 rounded-xl bg-forest-900 border border-forest-700 flex items-center justify-center text-cloud hover:border-cloud/50 transition cursor-pointer"
                title="Toggle Left Side Panel"
              >
                <MessageSquare className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-cloud/15 border border-cloud/35 flex items-center justify-center text-cloud shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h1 className="font-display font-black text-sm text-foreground tracking-wide leading-tight">
                    NEXUS AI COPILOT
                  </h1>
                  <span className="text-[10px] text-emerald-400 font-bold flex items-center gap-1">
                    <Brain className="w-3 h-3" />
                    <span>Vision &amp; Handwritten OCR Ready</span>
                  </span>
                </div>
              </div>
            </div>

            {isGuest && (
              <span className="px-2.5 py-1 rounded-full bg-red-500/10 border border-red-500/35 text-red-400 font-mono text-[10px] font-bold uppercase">
                GUEST LOCK ({3 - guestCount} LEFT)
              </span>
            )}
          </header>

          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex gap-3 max-w-3xl ${m.sender === 'user' ? 'ml-auto flex-row-reverse' : ''}`}
              >
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 shadow-md ${
                    m.sender === 'user'
                      ? 'bg-cloud text-forest-950 font-bold'
                      : 'bg-forest-850 border border-cloud/35 text-cloud'
                  }`}
                >
                  {m.sender === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                </div>

                <div
                  className={`group relative rounded-2xl p-4 text-xs sm:text-sm shadow-md transition-all ${
                    m.sender === 'user'
                      ? 'bg-cloud text-forest-950 font-bold rounded-tr-none'
                      : 'glass-card border border-forest-700 text-foreground rounded-tl-none'
                  }`}
                >
                  {m.imageUrl && (
                    <div className="mb-3 max-w-xs rounded-xl overflow-hidden border border-forest-700 shadow-md">
                      <img src={m.imageUrl} alt="Attached" className="w-full h-auto object-cover max-h-48" />
                    </div>
                  )}

                  {m.sender === 'user' ? (
                    <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>
                  ) : (
                    <div>{renderFormattedText(m.text)}</div>
                  )}

                  <div className={`mt-2 pt-1.5 border-t flex items-center justify-between text-[10px] font-mono ${
                    m.sender === 'user' ? 'border-forest-950/20 text-forest-950/75' : 'border-forest-700 text-forest-400'
                  }`}>
                    <span>{m.timestamp}</span>
                    {m.sender === 'ai' && (
                      <button
                        onClick={() => handleCopyText(m.text, m.id)}
                        aria-label="Copy response"
                        className="hover:text-cloud transition flex items-center gap-1 cursor-pointer"
                      >
                        {copiedId === m.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}

            {isTyping && (
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-forest-850 border border-cloud/35 flex items-center justify-center text-cloud shrink-0">
                  <Bot className="w-4 h-4" />
                </div>
                <div className="glass-card rounded-2xl px-4 py-3 border border-forest-700 text-xs text-cloud font-mono font-bold flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>NEXUS AI IS SYNTHESIZING RESPONSE...</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          <footer className="p-3 sm:p-4 border-t border-forest-700 bg-forest-950/85 backdrop-blur-md shrink-0 space-y-2.5">
            {attachedImage && (
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-cloud/12 border border-cloud/35 text-xs text-cloud">
                <span className="font-bold truncate flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4" />
                  <span>{attachedFileName || 'Handwritten Note / Photo Attached'}</span>
                </span>
                <button
                  onClick={() => { setAttachedImage(null); setAttachedFileName(null); }}
                  aria-label="Remove attachment"
                  className="hover:text-foreground cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {AI_SUGGESTIONS.slice(0, 3).map((sug, i) => (
                <button
                  key={i}
                  onClick={() => handleSendMessage(sug)}
                  className="px-3 py-1.5 rounded-full bg-forest-900 hover:bg-forest-800 border border-forest-700 hover:border-cloud/45 text-[11px] font-bold text-forest-300 hover:text-cloud transition shrink-0 cursor-pointer"
                >
                  {sug}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Attach document or image"
                className="w-11 h-11 rounded-2xl bg-forest-900 border border-forest-700 hover:border-cloud/60 flex items-center justify-center text-forest-300 hover:text-cloud transition shrink-0 cursor-pointer"
                title="Attach Handwritten Note / Photo / Document"
              >
                <Paperclip className="w-4 h-4" />
              </button>

              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileUpload}
                accept="image/*,.pdf,.txt,.docx"
                className="hidden"
              />

              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                placeholder="Ask Nexus AI or attach a handwritten note photo..."
                className="flex-1 forest-input rounded-2xl px-4 py-3 text-xs sm:text-sm placeholder:text-forest-400"
              />

              <button
                onClick={() => handleSendMessage()}
                disabled={isTyping || (!inputText.trim() && !attachedImage)}
                aria-label="Send message"
                className="w-11 h-11 rounded-2xl bg-cloud hover:bg-cloud-bright text-forest-950 font-bold flex items-center justify-center disabled:opacity-40 transition shrink-0 shadow-lg cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </footer>
        </main>
      </div>
    </div>
  );
}
