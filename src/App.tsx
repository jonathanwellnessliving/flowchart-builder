/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
import {
  Upload,
  Plus,
  ChevronRight,
  AlertCircle,
  Loader2,
  PenLine,
  X,
  GitBranch,
  Eye,
  EyeOff,
  ExternalLink,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import type { FlowchartItem } from './flowchart/types';
import FlowchartPreview from './flowchart/FlowchartPreview';

const MAX_DEPTH = 4;

function generateId() {
  return Math.random().toString(36).substr(2, 9);
}

// ---------------------------------------------------------------------------
// Parse steps JSON (from n8n/ChatGPT) into FlowchartItem[]
// Handles nested conditions with yesBranch / noBranch arrays.
// ---------------------------------------------------------------------------

function parseStepsFromJson(steps: unknown[]): FlowchartItem[] {
  const result: FlowchartItem[] = [];

  for (const raw of steps) {
    const step = raw as Record<string, unknown>;

    if (step.type === 'condition') {
      const conditionId = generateId();
      const yesBranch = Array.isArray(step.yesBranch) ? parseStepsFromJson(step.yesBranch) : [];
      const noBranch = Array.isArray(step.noBranch) ? parseStepsFromJson(step.noBranch) : [];

      // YES is the indented branch; NO becomes a sibling in the main list
      result.push({
        id: conditionId,
        type: 'condition',
        action: (step.action as string) || '',
        actor: (step.actor as string) || '',
        branchType: yesBranch.length > 0 ? 'yes' : undefined,
        branches: yesBranch.length > 0 ? [yesBranch] : [],
      });

      if (noBranch.length > 0) {
        result.push({
          ...noBranch[0],
          branchLabel: 'no' as const,
          parentConditionId: conditionId,
        });
        // Any extra NO steps continue in the main flow
        for (let i = 1; i < noBranch.length; i++) {
          result.push(noBranch[i]);
        }
      }
    } else {
      result.push({
        id: generateId(),
        type: 'step',
        action: (step.action as string) || '',
        actor: (step.actor as string) || '',
        branches: [],
      });
    }
  }

  return result;
}

// ---------------------------------------------------------------------------
// Recursive StepList component
// ---------------------------------------------------------------------------

interface StepListProps {
  items: FlowchartItem[];
  depth: number;
  onChange: (items: FlowchartItem[]) => void;
}

function StepList({ items, depth, onChange }: StepListProps) {
  const addItem = (type: FlowchartItem['type']) => {
    onChange([...items, { id: generateId(), type, action: '', actor: '', branches: [] }]);
  };

  const removeItem = (id: string) => {
    if (items.length === 1 && depth === 0) return;
    const itemToRemove = items.find(item => item.id === id);
    if (!itemToRemove) return;

    let newItems = items.filter(item => item.id !== id);

    if (itemToRemove.branchLabel && itemToRemove.parentConditionId) {
      // Removing a YES/NO sibling — clear the paired condition's branch
      newItems = newItems.map(item =>
        item.id === itemToRemove.parentConditionId
          ? { ...item, branchType: undefined, branches: [] }
          : item
      );
    } else if (itemToRemove.type === 'condition' && itemToRemove.branchType) {
      // Removing a condition that has branches — remove its paired sibling too
      newItems = newItems.filter(item => item.parentConditionId !== id);
    }

    onChange(newItems);
  };

  const updateItem = (id: string, field: 'action' | 'actor', value: string) => {
    onChange(items.map(item => item.id === id ? { ...item, [field]: value } : item));
  };

  const addYesNoBranch = (conditionId: string, indentedBranch: 'yes' | 'no') => {
    const siblingLabel: 'yes' | 'no' = indentedBranch === 'yes' ? 'no' : 'yes';
    const branchStep: FlowchartItem = { id: generateId(), type: 'step', action: '', actor: '', branches: [], branchLabel: indentedBranch };
    const siblingStep: FlowchartItem = {
      id: generateId(), type: 'step', action: '', actor: '', branches: [],
      branchLabel: siblingLabel,
      parentConditionId: conditionId,
    };
    const updatedItems = items.map(item =>
      item.id === conditionId
        ? { ...item, branchType: indentedBranch, branches: [[branchStep]] }
        : item
    );
    onChange([...updatedItems, siblingStep]);
  };

  const swapBranches = (conditionId: string) => {
    onChange(items.map(item => {
      if (item.id === conditionId) {
        return { ...item, branchType: item.branchType === 'yes' ? 'no' : 'yes' };
      }
      if (item.parentConditionId === conditionId) {
        return { ...item, branchLabel: item.branchLabel === 'yes' ? 'no' : 'yes' };
      }
      return item;
    }));
  };

  const updateBranch = (conditionId: string, branchItems: FlowchartItem[]) => {
    onChange(items.map(item => {
      if (item.id !== conditionId) return item;
      if (branchItems.length === 0) return { ...item, branchType: undefined, branches: [] };
      return { ...item, branches: [branchItems] };
    }));
  };

  return (
    <div className="space-y-3">
      <AnimatePresence initial={false}>
        {items.map((item, index) => {
          const isCondition = item.type === 'condition';
          const isYes = item.branchLabel === 'yes';
          const isNo = item.branchLabel === 'no';

          const inputBase = 'w-full px-4 py-2.5 border rounded-xl focus:outline-none focus:ring-2 transition-all text-sm';
          const inputStyle = isYes
            ? `${inputBase} bg-emerald-50 border-emerald-200 focus:ring-emerald-500/20 focus:border-emerald-500`
            : isNo
            ? `${inputBase} bg-red-50 border-red-200 focus:ring-red-500/20 focus:border-red-500`
            : `${inputBase} bg-gray-50 border-gray-200 focus:ring-indigo-500/20 focus:border-indigo-500`;

          return (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              transition={{ duration: 0.15 }}
            >
              {/* Item row */}
              <div className="flex items-start gap-3 group">
                {/* Badge */}
                {isCondition ? (
                  <div className="w-6 h-6 shrink-0 flex items-center justify-center mt-2.5">
                    <div className="w-[18px] h-[18px] bg-amber-100 border-2 border-amber-400 rotate-45 rounded-sm" />
                  </div>
                ) : isYes || isNo ? (
                  <div className="shrink-0 mt-2.5">
                    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                      isYes ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600'
                    }`}>
                      {isYes ? 'YES' : 'NO'}
                    </span>
                  </div>
                ) : (
                  <div className="w-6 h-6 shrink-0 bg-gray-100 text-gray-400 text-[10px] font-bold rounded-full flex items-center justify-center mt-2.5">
                    {index + 1}
                  </div>
                )}

                {/* Inputs */}
                {isCondition ? (
                  <div className="flex-1 p-3 bg-amber-50 border border-amber-200 rounded-xl">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={item.action}
                        onChange={e => updateItem(item.id, 'action', e.target.value)}
                        placeholder="e.g., Did the customer show up?"
                        className="w-full px-4 py-2.5 bg-white border border-amber-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all text-sm"
                      />
                      <input
                        type="text"
                        value={item.actor}
                        onChange={e => updateItem(item.id, 'actor', e.target.value)}
                        placeholder="Who evaluates this?"
                        className="w-full px-4 py-2.5 bg-white border border-amber-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all text-sm"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={item.action}
                      onChange={e => updateItem(item.id, 'action', e.target.value)}
                      placeholder="What happens next?"
                      className={inputStyle}
                    />
                    <input
                      type="text"
                      value={item.actor}
                      onChange={e => updateItem(item.id, 'actor', e.target.value)}
                      placeholder="Who performs this action?"
                      className={inputStyle}
                    />
                  </div>
                )}

                {/* Delete */}
                <button
                  type="button"
                  onClick={() => removeItem(item.id)}
                  className={`mt-2.5 p-1.5 text-gray-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all ${
                    items.length === 1 && depth === 0 ? 'invisible' : 'visible'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Indented YES/NO branch */}
              {isCondition && item.branches.length > 0 && (
                <div className="ml-9 mt-2">
                  <div className="flex items-center gap-2 mb-1">
                    <div className={`flex items-center gap-1 text-[10px] font-bold ${
                      item.branchType === 'yes' ? 'text-emerald-600' : 'text-red-500'
                    }`}>
                      <GitBranch className="w-3 h-3" />
                      {item.branchType === 'yes' ? 'YES' : 'NO'}
                    </div>
                    <button
                      type="button"
                      onClick={() => swapBranches(item.id)}
                      className="text-[10px] font-medium text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 px-1.5 py-0.5 rounded transition-all"
                    >
                      Swap
                    </button>
                  </div>
                  <div className={`pl-4 border-l-2 ${
                    item.branchType === 'yes' ? 'border-emerald-300' : 'border-red-300'
                  }`}>
                    <StepList
                      items={item.branches[0]}
                      depth={depth + 1}
                      onChange={newItems => updateBranch(item.id, newItems)}
                    />
                  </div>
                </div>
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>

      {/* Add buttons */}
      {(() => {
        const lastItem = items[items.length - 1];
        const pendingCondition = lastItem?.type === 'condition' && lastItem.branches.length === 0;

        return (
          <div className={`flex items-center gap-4 flex-wrap ${depth === 0 ? 'pl-9' : ''}`}>
            {pendingCondition ? (
              <>
                {depth < MAX_DEPTH && (
                  <>
                    <button
                      type="button"
                      onClick={() => addYesNoBranch(lastItem.id, 'yes')}
                      className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 hover:text-emerald-700 transition-colors"
                    >
                      <GitBranch className="w-3.5 h-3.5" />
                      Add YES branch
                    </button>
                    <button
                      type="button"
                      onClick={() => addYesNoBranch(lastItem.id, 'no')}
                      className="flex items-center gap-1.5 text-xs font-semibold text-red-500 hover:text-red-600 transition-colors"
                    >
                      <GitBranch className="w-3.5 h-3.5" />
                      Add NO branch
                    </button>
                  </>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => addItem('step')}
                  className="flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Step
                </button>
                {depth < MAX_DEPTH - 1 && (
                  <button
                    type="button"
                    onClick={() => addItem('condition')}
                    className="flex items-center gap-1.5 text-xs font-semibold text-amber-600 hover:text-amber-700 transition-colors"
                  >
                    <GitBranch className="w-3.5 h-3.5" />
                    Add Condition
                  </button>
                )}
              </>
            )}
          </div>
        );
      })()}
    </div>
  );
}

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------

export default function App() {
  const [isParsing, setIsParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [isMiroExporting, setIsMiroExporting] = useState(false);
  const [miroResult, setMiroResult] = useState<{ boardUrl: string } | null>(null);
  const [miroError, setMiroError] = useState<string | null>(null);

  // Form state
  const [roles, setRoles] = useState('');
  const [trigger, setTrigger] = useState('');
  const [items, setItems] = useState<FlowchartItem[]>([
    { id: generateId(), type: 'step', action: '', actor: '', branches: [] }
  ]);
  const [end, setEnd] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleParseFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    setIsParsing(true);
    setError(null);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetch('/api/parse', { method: 'POST', body: formData });

      if (response.ok) {
        const data = await response.json();
        if (data.roles) setRoles(data.roles);
        if (data.trigger) setTrigger(data.trigger);
        if (Array.isArray(data.steps) && data.steps.length > 0) {
          setItems(parseStepsFromJson(data.steps));
        }
        if (data.end) setEnd(data.end);
      } else {
        const data = await response.json();
        setError(data.error || 'Failed to parse document');
      }
    } catch {
      setError('Failed to parse document. Please try again.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowPreview(prev => !prev);
  };

  const handleSendToMiro = async () => {
    setIsMiroExporting(true);
    setMiroResult(null);
    setMiroError(null);

    try {
      const response = await fetch('/api/miro/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items, trigger, end }),
      });

      const data = await response.json();

      if (response.ok) {
        setMiroResult({ boardUrl: data.boardUrl });
      } else {
        setMiroError(data.error || 'Failed to export to Miro');
      }
    } catch {
      setMiroError('Failed to export to Miro. Please try again.');
    } finally {
      setIsMiroExporting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#1A1A1A] font-sans selection:bg-indigo-100">
      {/* Header */}
      <header className="border-b border-gray-200 bg-white/80 backdrop-blur-md sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
              <Plus className="text-white w-5 h-5" />
            </div>
            <h1 className="text-lg font-semibold tracking-tight">Flowchart Builder</h1>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-12">
        {/* Hero Section */}
        <section className="mb-16">
          <div className="mb-8">
            <h2 className="text-3xl font-bold tracking-tight mb-2">Build a Flowchart</h2>
            <p className="text-gray-500 max-w-2xl">
              Create a flowchart using the form below. You can also upload a file if you have a meeting transcript or text document outlining your requirements.
            </p>
          </div>

          {/* Form Card */}
          <div className="bg-white border border-gray-200 rounded-2xl p-8 shadow-sm">
            <div className="flex items-center justify-between mb-8">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center">
                  <PenLine className="w-5 h-5" />
                </div>
                <h3 className="text-xl font-bold tracking-tight">Fill Out the Form or Upload a File</h3>
              </div>
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  accept=".txt,.md,.pdf,.docx"
                  onChange={handleParseFile}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isParsing}
                  className="flex items-center gap-2 px-4 py-2 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:text-indigo-600 hover:border-indigo-300 hover:bg-indigo-50 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  {isParsing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Reading file...
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4" />
                      Upload a file to autofill
                    </>
                  )}
                </button>
              </div>
            </div>

            <form onSubmit={handleManualSubmit} className="space-y-8">
              <div className="space-y-2">
                <label className="text-sm font-semibold text-gray-700">Who is involved in this process?</label>
                <input
                  type="text"
                  value={roles}
                  onChange={(e) => setRoles(e.target.value)}
                  placeholder="e.g. Project Manager, Developer, QA"
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm"
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-semibold text-gray-700">What starts the process?</label>
                <input
                  type="text"
                  value={trigger}
                  onChange={(e) => setTrigger(e.target.value)}
                  placeholder="e.g. New feature request received"
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm"
                />
              </div>

              <div className="space-y-4">
                <label className="text-sm font-semibold text-gray-700">What happens during the process?</label>
                <StepList items={items} depth={0} onChange={setItems} />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-semibold text-gray-700">What ends the process?</label>
                <input
                  type="text"
                  value={end}
                  onChange={(e) => setEnd(e.target.value)}
                  placeholder="e.g. Feature deployed to production"
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm"
                />
              </div>

              <div className="pt-4 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={handleSendToMiro}
                  disabled={isMiroExporting}
                  className="flex items-center gap-2 px-6 py-3 border-2 border-[#FFD02F] bg-[#FFF9E0] text-[#050038] font-semibold rounded-xl hover:bg-[#FFD02F] disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  {isMiroExporting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Sending...
                    </>
                  ) : (
                    <>
                      <ExternalLink className="w-4 h-4" />
                      Send to Miro
                    </>
                  )}
                </button>
                <button
                  type="submit"
                  className="flex items-center gap-2 px-8 py-3 bg-indigo-600 text-white font-semibold rounded-xl hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-200"
                >
                  {showPreview ? (
                    <>
                      <EyeOff className="w-4 h-4" />
                      Hide Preview
                    </>
                  ) : (
                    <>
                      <Eye className="w-4 h-4" />
                      Preview Flowchart
                      <ChevronRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* Status Messages */}
          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="mt-4 p-4 bg-red-50 border border-red-100 rounded-xl flex items-center gap-3 text-red-700 text-sm"
              >
                <AlertCircle className="w-5 h-5 shrink-0" />
                {error}
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {miroResult && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="mt-4 p-4 bg-[#FFF9E0] border border-[#FFD02F] rounded-xl flex items-center justify-between text-sm"
              >
                <span className="font-medium text-[#050038]">Flowchart exported to Miro!</span>
                <a
                  href={miroResult.boardUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 font-semibold text-indigo-600 hover:text-indigo-700 transition-colors"
                >
                  Open board
                  <ExternalLink className="w-4 h-4" />
                </a>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {miroError && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="mt-4 p-4 bg-red-50 border border-red-100 rounded-xl flex items-center gap-3 text-red-700 text-sm"
              >
                <AlertCircle className="w-5 h-5 shrink-0" />
                {miroError}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Flowchart Preview */}
          <AnimatePresence>
            {showPreview && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 20 }}
                transition={{ duration: 0.3 }}
                className="mt-8"
              >
                <h3 className="text-lg font-bold tracking-tight mb-4">Flowchart Preview</h3>
                <FlowchartPreview items={items} trigger={trigger} end={end} />
              </motion.div>
            )}
          </AnimatePresence>
        </section>

      </main>
    </div>
  );
}
