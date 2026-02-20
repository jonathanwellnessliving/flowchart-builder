/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Upload,
  FileText,
  Trash2,
  Download,
  Clock,
  Plus,
  ChevronRight,
  File,
  AlertCircle,
  CheckCircle2,
  Loader2,
  PenLine,
  X,
  GitBranch,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface Document {
  id: number;
  name: string;
  mime_type: string;
  size: number;
  created_at: string;
}

const MAX_DEPTH = 4;

function generateId() {
  return Math.random().toString(36).substr(2, 9);
}

interface FlowchartItem {
  id: string;
  type: 'step' | 'condition';
  action: string;
  actor: string;
  branches: FlowchartItem[][];
  branchType?: 'yes' | 'no';       // condition: which path is indented
  branchLabel?: 'yes' | 'no';      // sibling item: which path this represents
  parentConditionId?: string;       // sibling item: links back to its condition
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
    const branchStep: FlowchartItem = { id: generateId(), type: 'step', action: '', actor: '', branches: [] };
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
                  <div className={`flex items-center gap-1 text-[10px] font-bold mb-1 ${
                    item.branchType === 'yes' ? 'text-emerald-600' : 'text-red-500'
                  }`}>
                    <GitBranch className="w-3 h-3" />
                    {item.branchType === 'yes' ? 'YES' : 'NO'}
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
      <div className={`flex items-center gap-4 flex-wrap ${depth === 0 ? 'pl-9' : ''}`}>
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
        {(() => {
          const lastItem = items[items.length - 1];
          if (!lastItem || lastItem.type !== 'condition') return null;
          if (lastItem.branches.length > 0) return null;
          if (depth >= MAX_DEPTH) return null;
          return (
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
          );
        })()}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Serialize items tree for form submission
// ---------------------------------------------------------------------------

function serializeItems(items: FlowchartItem[], indent = 0): string {
  return items.map((item, i) => {
    const prefix = '  '.repeat(indent);
    const label = item.type === 'condition' ? '◇ Condition' : `${i + 1}.`;
    let text = `${prefix}${label} ${item.action || '[Empty]'} — by: ${item.actor || '[Unknown]'}`;
    if (item.branches.length > 0) {
      item.branches.forEach((branch, bi) => {
        text += `\n${prefix}  Branch ${bi + 1}:\n${serializeItems(branch, indent + 2)}`;
      });
    }
    return text;
  }).join('\n');
}

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------

export default function App() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Form state
  const [roles, setRoles] = useState('');
  const [trigger, setTrigger] = useState('');
  const [items, setItems] = useState<FlowchartItem[]>([
    { id: generateId(), type: 'step', action: '', actor: '', branches: [] }
  ]);
  const [end, setEnd] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchDocuments = useCallback(async () => {
    try {
      const response = await fetch('/api/documents');
      if (response.ok) {
        const data = await response.json();
        setDocuments(data);
      }
    } catch (err) {
      console.error('Failed to fetch documents:', err);
    }
  }, []);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  const handleUpload = async (file: File) => {
    setIsUploading(true);
    setError(null);
    setSuccess(null);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetch('/api/upload', { method: 'POST', body: formData });

      if (response.ok) {
        setSuccess(`Successfully uploaded ${file.name}`);
        fetchDocuments();
        setRoles('');
        setTrigger('');
        setItems([{ id: generateId(), type: 'step', action: '', actor: '', branches: [] }]);
        setEnd('');
      } else {
        const data = await response.json();
        setError(data.error || 'Failed to upload document');
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setIsUploading(false);
    }
  };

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
          setItems(data.steps.map((s: { action: string; actor: string }) => ({
            id: generateId(),
            type: 'step' as const,
            action: s.action,
            actor: s.actor,
            branches: [],
          })));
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

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const timestamp = new Date().toLocaleString();
    const content = `
# Flowchart Build: ${timestamp}

## Job Roles Involved
${roles || 'Not specified'}

## Process Trigger (Start)
${trigger || 'Not specified'}

## Process Steps
${serializeItems(items)}

## Process End
${end || 'Not specified'}
    `.trim();

    const blob = new Blob([content], { type: 'text/markdown' });
    const file = new File([blob], `manual_flowchart_${Date.now()}.md`, { type: 'text/markdown' });
    await handleUpload(file);
  };

  const handleDelete = async (id: number) => {
    try {
      const response = await fetch(`/api/documents/${id}`, { method: 'DELETE' });
      if (response.ok) setDocuments(prev => prev.filter(doc => doc.id !== id));
    } catch (err) {
      console.error('Failed to delete document:', err);
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const getTimeRemaining = (createdAt: string) => {
    const remaining = new Date(createdAt).getTime() + 7 * 24 * 60 * 60 * 1000 - Date.now();
    if (remaining <= 0) return 'Expired';
    const days = Math.floor(remaining / (24 * 60 * 60 * 1000));
    const hours = Math.floor((remaining % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
    return days > 0 ? `${days}d ${hours}h left` : `${hours}h left`;
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#1A1A1A] font-sans selection:bg-indigo-100">
      {/* Header */}
      <header className="border-b border-gray-200 bg-white/80 backdrop-blur-md sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
              <Plus className="text-white w-5 h-5" />
            </div>
            <h1 className="text-lg font-semibold tracking-tight">Flowchart Builder</h1>
          </div>
          <nav className="flex items-center gap-6 text-sm font-medium text-gray-500">
            <a href="#" className="text-indigo-600">Workspace</a>
            <a href="#" className="hover:text-gray-900 transition-colors">Templates</a>
            <a href="#" className="hover:text-gray-900 transition-colors">Documentation</a>
          </nav>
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
                <h3 className="text-xl font-bold tracking-tight">Build a flowchart here</h3>
              </div>
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  accept=".txt,.md,.pdf,.docx,.png,.jpg,.jpeg"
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
              <div className="grid gap-6 md:grid-cols-2">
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

              <div className="pt-4 flex justify-end">
                <button
                  type="submit"
                  disabled={isUploading}
                  className="flex items-center gap-2 px-8 py-3 bg-indigo-600 text-white font-semibold rounded-xl hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg shadow-indigo-200"
                >
                  {isUploading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Submitting...
                    </>
                  ) : (
                    <>
                      Submit Flowchart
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
            {success && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="mt-4 p-4 bg-emerald-50 border border-emerald-100 rounded-xl flex items-center gap-3 text-emerald-700 text-sm"
              >
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                {success}
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* Documents List */}
        <section>
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-xl font-semibold flex items-center gap-2">
              Recent Documents
              <span className="text-xs font-normal bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full">
                {documents.length}
              </span>
            </h3>
            <div className="flex items-center gap-2 text-xs text-gray-400">
              <Clock className="w-3.5 h-3.5" />
              Stored for 7 days
            </div>
          </div>

          {documents.length === 0 ? (
            <div className="bg-white border border-gray-100 rounded-2xl p-12 text-center">
              <div className="w-12 h-12 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-4">
                <File className="text-gray-300 w-6 h-6" />
              </div>
              <p className="text-gray-400 text-sm">No documents uploaded yet.</p>
            </div>
          ) : (
            <div className="grid gap-4">
              <AnimatePresence mode="popLayout">
                {documents.map((doc) => (
                  <motion.div
                    key={doc.id}
                    layout
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    className="group bg-white border border-gray-100 rounded-xl p-4 flex items-center justify-between hover:shadow-sm hover:border-gray-200 transition-all"
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-gray-50 rounded-lg flex items-center justify-center text-gray-400 group-hover:bg-indigo-50 group-hover:text-indigo-500 transition-colors">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className="font-medium text-sm text-gray-900 truncate">{doc.name}</h4>
                        <div className="flex items-center gap-3 mt-0.5">
                          <span className="text-xs text-gray-400">{formatSize(doc.size)}</span>
                          <span className="w-1 h-1 bg-gray-200 rounded-full" />
                          <span className="text-xs text-indigo-500 font-medium flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {getTimeRemaining(doc.created_at)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <a
                        href={`/api/documents/${doc.id}/download`}
                        className="p-2 text-gray-400 hover:text-gray-900 hover:bg-gray-50 rounded-lg transition-all"
                        title="Download"
                      >
                        <Download className="w-4 h-4" />
                      </a>
                      <button
                        onClick={() => handleDelete(doc.id)}
                        className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                        title="Delete"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <button className="flex items-center gap-1 px-3 py-1.5 bg-indigo-600 text-white text-xs font-medium rounded-lg hover:bg-indigo-700 transition-colors ml-2 shrink-0">
                        Build Flowchart
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          )}
        </section>

        {/* Footer Info */}
        <footer className="mt-20 pt-8 border-t border-gray-100">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="space-y-3">
              <h5 className="text-xs font-bold uppercase tracking-wider text-gray-400">Privacy First</h5>
              <p className="text-sm text-gray-500 leading-relaxed">
                Your documents are stored locally and automatically purged after 7 days. We never use your data for training.
              </p>
            </div>
            <div className="space-y-3">
              <h5 className="text-xs font-bold uppercase tracking-wider text-gray-400">Smart Analysis</h5>
              <p className="text-sm text-gray-500 leading-relaxed">
                Our engine parses your documents to extract steps, decision points, and actors for your flowcharts.
              </p>
            </div>
            <div className="space-y-3">
              <h5 className="text-xs font-bold uppercase tracking-wider text-gray-400">Export Ready</h5>
              <p className="text-sm text-gray-500 leading-relaxed">
                Export your finished flowcharts to SVG, PNG, or Mermaid.js format for easy sharing.
              </p>
            </div>
          </div>
        </footer>
      </main>
    </div>
  );
}
