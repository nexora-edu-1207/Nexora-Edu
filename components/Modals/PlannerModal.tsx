'use client';

import React, { useState } from 'react';
import { X, CalendarPlus, CheckCircle2 } from 'lucide-react';
import { useCyberToast } from '@/components/CyberToast';

interface PlannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (item: { time: string; title: string; location: string }) => void;
}

export default function PlannerModal({ isOpen, onClose, onAdd }: PlannerModalProps) {
  const toast = useCyberToast();
  const [time, setTime] = useState('');
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!time.trim() || !title.trim()) return;

    onAdd({
      time: time.trim(),
      title: title.trim(),
      location: location.trim() || 'Main Academic Block'
    });

    toast.success('Routine Entry Added', `${title.trim()} scheduled at ${time.trim()}`);
    setTime('');
    setTitle('');
    setLocation('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="relative w-full max-w-md glass-panel rounded-3xl border border-forest-700 p-6 sm:p-8 shadow-lg bg-forest-950">
        <div className="flex items-center justify-between pb-4 border-b border-forest-700">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cloud/15 border border-cloud/35 flex items-center justify-center text-cloud">
              <CalendarPlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display font-black text-lg text-foreground tracking-wide">ADD DAILY ROUTINE</h3>
              <p className="text-xs text-forest-400">Schedule classes, labs, and study checkpoints</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="w-9 h-9 rounded-xl bg-forest-900 border border-forest-700 text-forest-300 hover:text-cloud flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-2">
              Time
            </label>
            <input
              type="text"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              placeholder="e.g. 09:30 AM or 02:00 PM"
              className="w-full forest-input rounded-2xl px-4 py-3 text-sm"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-2">
              Class / Activity Name
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Engineering Mechanics Lab"
              className="w-full forest-input rounded-2xl px-4 py-3 text-sm"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-2">
              Location / Block
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Workshop Block 3"
              className="w-full forest-input rounded-2xl px-4 py-3 text-sm"
            />
          </div>

          <button
            type="submit"
            className="w-full cyber-button-primary py-3.5 min-h-[48px] rounded-xl flex items-center justify-center gap-2 text-xs font-black mt-4"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>SAVE TO ROUTINE</span>
          </button>
        </form>
      </div>
    </div>
  );
}
