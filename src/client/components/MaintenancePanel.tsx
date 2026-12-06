import { useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  History,
  Loader2,
  Plus,
  Repeat,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import type { MaintenanceTask, PrinterWithDetails } from '../../shared/types';
import { api } from '../lib/api';
import { formatRelativeDue, formatShortDate, todayLocalIsoDate } from '../lib/format';
import { useConfirm } from './ui/useConfirm';

const TASK_PRESETS = [
  { title: 'Nozzle change / inspection', category: 'nozzle', intervalDays: 90 },
  { title: 'Bed leveling & first-layer check', category: 'calibration', intervalDays: 30 },
  { title: 'Lubricate rods & lead screws', category: 'lubrication', intervalDays: 30 },
  { title: 'Belt tension check', category: 'belts', intervalDays: 60 },
  { title: 'PTFE tube wear check', category: 'ptfe', intervalDays: 60 },
  { title: 'Wash build plate with dish soap', category: 'bed', intervalDays: 14 },
];

interface MaintenancePanelProps {
  printer: PrinterWithDetails;
  onRefresh: () => Promise<void>;
  onToast: (message: string) => void;
}

export function MaintenancePanel({ printer, onRefresh, onToast }: MaintenancePanelProps) {
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [editingTask, setEditingTask] = useState<MaintenanceTask | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('general');
  const [isRecurring, setIsRecurring] = useState(true);
  const [intervalDays, setIntervalDays] = useState(30);
  const [dueDate, setDueDate] = useState(todayLocalIsoDate());
  const [notes, setNotes] = useState('');
  const [savingTask, setSavingTask] = useState(false);

  const [completingTask, setCompletingTask] = useState<MaintenanceTask | null>(null);
  const [completionNotes, setCompletionNotes] = useState('');
  const [submittingComplete, setSubmittingComplete] = useState(false);

  const [showHistory, setShowHistory] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openAddTask = () => {
    setEditingTask(null);
    setTitle('');
    setCategory('general');
    setIsRecurring(true);
    setIntervalDays(30);
    setDueDate(todayLocalIsoDate());
    setNotes('');
    setError(null);
    setShowTaskForm(true);
  };

  const openEditTask = (task: MaintenanceTask) => {
    setEditingTask(task);
    setTitle(task.title);
    setCategory(task.category);
    setIsRecurring(Boolean(task.intervalDays));
    setIntervalDays(task.intervalDays ?? 30);
    setDueDate(task.dueDate);
    setNotes(task.notes);
    setError(null);
    setShowTaskForm(true);
  };

  const applyPreset = (preset: (typeof TASK_PRESETS)[number]) => {
    setTitle(preset.title);
    setCategory(preset.category);
    setIsRecurring(true);
    setIntervalDays(preset.intervalDays);
    // Default due date to interval days from today
    const target = new Date();
    target.setDate(target.getDate() + preset.intervalDays);
    const y = target.getFullYear();
    const m = String(target.getMonth() + 1).padStart(2, '0');
    const d = String(target.getDate()).padStart(2, '0');
    setDueDate(`${y}-${m}-${d}`);
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Task title is required.');
      return;
    }
    setSavingTask(true);
    setError(null);
    try {
      const payload = {
        title: title.trim(),
        category,
        intervalDays: isRecurring ? Math.max(1, intervalDays) : null,
        dueDate,
        notes: notes.trim(),
      };
      if (editingTask) {
        await api.updateMaintenanceTask(editingTask.id, payload);
        onToast(`Updated "${payload.title}"`);
      } else {
        await api.createMaintenanceTask(printer.id, payload);
        onToast(`Scheduled "${payload.title}"`);
      }
      setShowTaskForm(false);
      setEditingTask(null);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save maintenance task');
    } finally {
      setSavingTask(false);
    }
  };

  const handleConfirmComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completingTask) return;
    setSubmittingComplete(true);
    try {
      const result = await api.completeMaintenanceTask(completingTask.id, {
        notes: completionNotes.trim(),
        completedDate: todayLocalIsoDate(),
      });
      const nextMsg = result.task.intervalDays
        ? `Logged "${completingTask.title}" — next due ${formatShortDate(result.task.dueDate)}`
        : `Completed "${completingTask.title}"`;
      onToast(nextMsg);
      setCompletingTask(null);
      setCompletionNotes('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to complete task');
    } finally {
      setSubmittingComplete(false);
    }
  };

  const handleDeleteTask = async (task: MaintenanceTask) => {
    if (!(await confirm('Delete this maintenance task?', `“${task.title}” and its history will be removed.`))) return;
    try {
      await api.deleteMaintenanceTask(task.id);
      onToast(`Deleted "${task.title}"`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete task');
    }
  };

  const renderUrgencyBadge = (task: MaintenanceTask) => {
    const label = formatRelativeDue(task.daysUntilDue, task.status);
    if (task.urgency === 'overdue') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-2xs font-semibold text-red-700">
          <AlertCircle className="h-3 w-3" />
          Overdue · {label}
        </span>
      );
    }
    if (task.urgency === 'due_soon') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-2xs font-semibold text-amber-800">
          <Clock className="h-3 w-3" />
          Due Soon · {label}
        </span>
      );
    }
    if (task.urgency === 'completed') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-2xs font-semibold text-emerald-700">
          <CheckCircle2 className="h-3 w-3" />
          Completed
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2 py-0.5 text-2xs font-medium text-zinc-600">
        <Calendar className="h-3 w-3" />
        {label}
      </span>
    );
  };

  return (
    <div className="border-t border-zinc-200 bg-zinc-50/70 p-4">
      {/* Sub-header */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Wrench className="h-4 w-4 text-zinc-600" />
          <h4 className="text-xs font-bold tracking-wide text-zinc-800 uppercase">
            Maintenance Schedule ({printer.tasks.length})
          </h4>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
              showHistory
                ? 'border-zinc-900 bg-zinc-900 text-white'
                : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            History ({printer.history.length})
          </button>
          <button
            type="button"
            onClick={openAddTask}
            className="inline-flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-accent-hover"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Task
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Inline Add/Edit Task Form */}
      {showTaskForm && (
        <form
          onSubmit={handleSaveTask}
          className="mb-3 space-y-3 rounded-2xl border border-accent/30 bg-white p-3.5 shadow-xs"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-900">
              {editingTask ? 'Edit Maintenance Task' : 'New Maintenance Task'}
            </span>
            <button
              type="button"
              onClick={() => {
                setShowTaskForm(false);
                setEditingTask(null);
              }}
              className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
              aria-label="Close task form"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {!editingTask && (
            <div className="flex flex-wrap gap-1.5">
              {TASK_PRESETS.map((preset) => (
                <button
                  key={preset.title}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-2xs font-medium text-zinc-700 hover:border-accent/60 hover:bg-accent-soft/60 hover:text-accent-strong"
                >
                  {preset.title} ({preset.intervalDays}d)
                </button>
              ))}
            </div>
          )}

          <div>
            <label className="mb-1 block text-2xs font-semibold text-zinc-700">
              Task Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Swap 0.4mm nozzle, lubricate Z lead screw..."
              className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-accent"
            />
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-2xs font-semibold text-zinc-700">
                Due Date *
              </label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-accent"
              />
            </div>

            <div>
              <label className="mb-1 block text-2xs font-semibold text-zinc-700">
                Schedule Type
              </label>
              <div className="grid grid-cols-2 rounded-xl border border-zinc-300 bg-zinc-50 p-0.5 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setIsRecurring(true)}
                  className={`rounded-lg py-1.5 ${
                    isRecurring ? 'bg-white text-zinc-900 shadow-2xs' : 'text-zinc-500'
                  }`}
                >
                  Recurring
                </button>
                <button
                  type="button"
                  onClick={() => setIsRecurring(false)}
                  className={`rounded-lg py-1.5 ${
                    !isRecurring ? 'bg-white text-zinc-900 shadow-2xs' : 'text-zinc-500'
                  }`}
                >
                  One-off
                </button>
              </div>
            </div>

            {isRecurring && (
              <div>
                <label className="mb-1 block text-2xs font-semibold text-zinc-700">
                  Repeat Every (days)
                </label>
                <input
                  type="number"
                  min={1}
                  max={3650}
                  value={intervalDays}
                  onChange={(e) => setIntervalDays(Math.max(1, Number(e.target.value)))}
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-accent"
                />
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-2xs font-semibold text-zinc-700">
              Checklist / Notes
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Tools, torque specs, lube type..."
              className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-accent"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowTaskForm(false);
                setEditingTask(null);
              }}
              className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingTask}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-60"
            >
              {savingTask && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {editingTask ? 'Save Task' : 'Schedule Task'}
            </button>
          </div>
        </form>
      )}

      {/* Completion Confirmation Drawer */}
      {completingTask && (
        <form
          onSubmit={handleConfirmComplete}
          className="mb-3 space-y-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-emerald-950">
              Mark complete: {completingTask.title}
            </p>
            <button
              type="button"
              onClick={() => setCompletingTask(null)}
              className="rounded-lg p-1 text-emerald-700 hover:bg-emerald-100"
              aria-label="Cancel completion"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="text-2xs text-emerald-800">
            {completingTask.intervalDays
              ? `This will log a completion record and advance the next due date by ${completingTask.intervalDays} days.`
              : 'This one-off task will be marked completed and logged in maintenance history.'}
          </p>
          <input
            type="text"
            value={completionNotes}
            onChange={(e) => setCompletionNotes(e.target.value)}
            placeholder="Optional log note (e.g. Installed new 0.4mm brass nozzle)"
            className="w-full rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs text-zinc-900 outline-none focus:border-emerald-600"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCompletingTask(null)}
              className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-900"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingComplete}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {submittingComplete ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              Log Completed
            </button>
          </div>
        </form>
      )}

      {/* Task List */}
      {printer.tasks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white px-4 py-5 text-center">
          <p className="text-xs font-medium text-zinc-700">No maintenance tasks scheduled yet.</p>
          <p className="mt-0.5 text-2xs text-zinc-500">
            Add nozzle changes, bed leveling, lubrication, or belt tension checks.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {printer.tasks.map((task) => (
            <div
              key={task.id}
              className={`flex flex-col gap-2.5 rounded-xl border bg-white p-3 sm:flex-row sm:items-center sm:justify-between ${
                task.urgency === 'overdue'
                  ? 'border-red-200'
                  : task.urgency === 'due_soon'
                    ? 'border-amber-200'
                    : 'border-zinc-200'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`text-sm font-semibold ${
                      task.status === 'completed' ? 'text-zinc-400 line-through' : 'text-zinc-900'
                    }`}
                  >
                    {task.title}
                  </span>
                  {renderUrgencyBadge(task)}
                </div>

                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-2xs text-zinc-500">
                  <span>Due {formatShortDate(task.dueDate)}</span>
                  {task.intervalDays ? (
                    <span className="inline-flex items-center gap-1">
                      <Repeat className="h-3 w-3 text-zinc-400" />
                      Every {task.intervalDays}d
                    </span>
                  ) : (
                    <span>One-off</span>
                  )}
                  {task.lastCompletedAt && (
                    <span>Last done {formatShortDate(task.lastCompletedAt)}</span>
                  )}
                </div>

                {task.notes && (
                  <p className="mt-1 text-xs text-zinc-500">{task.notes}</p>
                )}
              </div>

              <div className="flex items-center justify-end gap-1.5">
                {task.status !== 'completed' && (
                  <button
                    type="button"
                    onClick={() => {
                      setCompletingTask(task);
                      setCompletionNotes('');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Complete
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openEditTask(task)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-100"
                  aria-label={`Edit task ${task.title}`}
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteTask(task)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                  aria-label={`Delete task ${task.title}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* History Log */}
      {showHistory && (
        <div className="mt-3 rounded-xl border border-zinc-200 bg-white p-3.5">
          <h5 className="mb-2 text-xs font-bold text-zinc-700">Maintenance History</h5>
          {printer.history.length === 0 ? (
            <p className="text-xs text-zinc-500">
              No completed maintenance logs yet for this printer.
            </p>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {printer.history.map((entry) => (
                <li key={entry.id} className="py-2 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-800">
                      {entry.taskTitle}
                    </span>
                    <span className="shrink-0 text-2xs text-zinc-400">
                      {formatShortDate(entry.completedAt)}
                    </span>
                  </div>
                  {entry.notes && (
                    <p className="mt-0.5 text-xs text-zinc-500">{entry.notes}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {confirmDialog}
    </div>
  );
}
