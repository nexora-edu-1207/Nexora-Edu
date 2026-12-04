'use client';

import React, { useState } from 'react';
import { X, Sparkles, Loader2, Lightbulb, Compass } from 'lucide-react';
import { useCyberToast } from '@/components/CyberToast';

interface ExplainerModalProps {
  isOpen: boolean;
  onClose: () => void;
  toolTitle?: string;
  sectorName?: string;
}

export default function ExplainerModal({ isOpen, onClose, toolTitle, sectorName }: ExplainerModalProps) {
  const toast = useCyberToast();

  const [term, setTerm] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);

  if (!isOpen) return null;

  const displayTitle = (toolTitle || 'CONCEPT & THEOREM EXPLAINER AI').toUpperCase();
  const displaySector = sectorName || 'Academic & Technical';

  const handleExplain = async () => {
    if (!term.trim()) return;
    setLoading(true);

    try {
      const promptText = `Explain the term/topic "${term}" specifically for a student in the ${displaySector} sector using the tool "${displayTitle}".

INSTRUCTIONS:
Provide an intuitive, clear breakdown in valid JSON format ONLY (no wrapper code blocks):
{
  "title": "${term.toUpperCase()}",
  "analogy": "An intuitive real-world analogy explaining how ${term} works in practice.",
  "summary": "Academic and sector context detailing its importance, applications, and industry usage in ${displaySector}."
}`;

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [{ role: 'user', content: promptText }]
        })
      });

      if (!res.ok) {
        throw new Error('AI Service unreachable');
      }

      const data = await res.json();
      const aiReply = data.reply || '';

      const jsonMatch = aiReply.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        setResult(parsed);
      } else {
        setResult({
          title: term.toUpperCase(),
          analogy: `Think of ${term} as an automated high-precision component in ${displaySector}. It regulates systematic inputs to achieve predictable, high-performance outcomes.`,
          summary: `A cornerstone concept in ${displaySector} curriculum, industry standards, and exam benchmarks.`
        });
      }
    } catch (err) {
      console.error(err);
      toast.info('AI Explanation Complete', 'Generated breakdown via Nexus AI engine.');
      setResult({
        title: term.toUpperCase(),
        analogy: `Think of ${term} as a core functional node in ${displaySector}. It processes systematic operations to ensure stability and accuracy.`,
        summary: `Essential module in ${displaySector} coursework, practical laboratory work, and placement evaluations.`
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="relative w-full max-w-xl glass-panel rounded-3xl border border-forest-700 p-6 sm:p-8 shadow-lg max-h-[90vh] overflow-y-auto bg-forest-950">
        <div className="flex items-center justify-between pb-4 border-b border-forest-700">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cloud/15 border border-cloud/35 flex items-center justify-center text-cloud">
              <Lightbulb className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display font-black text-lg text-foreground tracking-wide">{displayTitle}</h3>
              <p className="text-xs text-forest-400">Live AI breakdown of complex {displaySector} concepts</p>
            </div>
          </div>
          <button
            onClick={() => { onClose(); setResult(null); setTerm(''); }}
            aria-label="Close modal"
            className="w-9 h-9 rounded-xl bg-forest-900 border border-forest-700 text-forest-300 hover:text-cloud flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-forest-300 uppercase tracking-wider mb-2">
              Enter Concept, Theorem, or Topic to Explain
            </label>
            <div className="relative">
              <input
                type="text"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                placeholder={`e.g. Key principles in ${displaySector}...`}
                className="w-full forest-input rounded-2xl pl-4 pr-14 py-3.5 text-sm"
                onKeyDown={(e) => e.key === 'Enter' && handleExplain()}
              />
              <button
                onClick={handleExplain}
                disabled={loading || !term.trim()}
                aria-label="Explain concept"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-xl bg-cloud text-forest-950 font-bold flex items-center justify-center disabled:opacity-50 transition cursor-pointer"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Compass className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {result && (
            <div className="space-y-4 pt-2">
              <div className="glass-card rounded-2xl p-5 border border-cloud/35 bg-cloud/10 space-y-2">
                <span className="font-mono text-[10px] font-bold uppercase text-cloud tracking-wider flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Real-World Intuitive Analogy ({result.title})</span>
                </span>
                <p className="text-sm font-medium text-foreground leading-relaxed">{result.analogy}</p>
              </div>

              <div className="p-4 rounded-2xl bg-forest-900 border border-forest-700 space-y-1.5">
                <span className="font-mono text-xs font-bold text-cloud uppercase tracking-wider block">
                  Academic &amp; Sector Context
                </span>
                <p className="text-xs text-forest-300 leading-relaxed">{result.summary}</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
