import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { useDraggable } from '@dnd-kit/core';
import { Calendar, CheckSquare, MessageSquare, Plus, Repeat } from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { PriorityBadge } from '../common/Badges';
import { formatDate, isOverdue } from '../../utils/format';

const KANBAN_COLUMNS = ['To Do', 'In Progress', 'In Review', 'Done'];

const COLUMN_DOT = {
  'To Do': '#6B7280',
  'In Progress': '#2563EB',
  'In Review': '#D97706',
  Done: '#059669',
};

function TaskCardContent({ task, onOpenTask, onMoveStatus }) {
  const overdue = isOverdue(task.dueDate, task.status);
  const totalCheck = (task.subtasks?.length || 0) + (task.checklist?.length || 0);
  const doneCheck =
    (task.subtasks?.filter((s) => s.completed).length || 0) +
    (task.checklist?.filter((c) => c.completed).length || 0);

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 5 }}>
        <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 500 }}>
          {task.taskKey}
        </span>
        <PriorityBadge priority={task.priority} />
      </div>

      <div
        onClick={(e) => {
          e.stopPropagation();
          onOpenTask(task);
        }}
        style={{
          fontWeight: 550,
          fontSize: 13,
          lineHeight: 1.35,
          color: 'var(--text-primary)',
          cursor: 'pointer',
          marginBottom: 7,
        }}
      >
        {task.title}
      </div>

      {task.labels?.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 7 }}>
          {task.labels.slice(0, 3).map((l, idx) => (
            <span
              key={`${l.name}-${idx}`}
              style={{
                fontSize: 10.5,
                padding: '1px 6px',
                borderRadius: 3,
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border)',
                color: 'var(--text-secondary)',
              }}
            >
              {l.name}
            </span>
          ))}
        </div>
      )}

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 6,
          paddingTop: 6,
          borderTop: '1px solid var(--border)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, color: 'var(--text-muted)' }}>
          {task.dueDate && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 3,
                color: overdue ? 'var(--danger)' : 'var(--text-muted)',
                fontWeight: overdue ? 600 : 400,
              }}
            >
              <Calendar size={11} />
              {formatDate(task.dueDate)}
            </span>
          )}
          {totalCheck > 0 && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
              <CheckSquare size={11} />
              {doneCheck}/{totalCheck}
            </span>
          )}
          {task.commentCount > 0 && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
              <MessageSquare size={11} />
              {task.commentCount}
            </span>
          )}
          {task.recurrence?.enabled && <Repeat size={11} title={`Repeats ${task.recurrence.interval}`} />}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <div style={{ display: 'flex', marginLeft: 4 }}>
            {(task.assignees || []).slice(0, 3).map((a) => (
              <span key={a._id} style={{ marginLeft: -5 }}>
                <Avatar user={a} size={20} />
              </span>
            ))}
          </div>
          {onMoveStatus && (
            <select
              aria-label={`Change status for ${task.taskKey}`}
              value={task.status}
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              onChange={(e) => onMoveStatus(task._id, e.target.value)}
              style={{
                fontSize: 10.5,
                padding: '1px 3px',
                borderRadius: 4,
                border: '1px solid var(--border)',
                background: 'var(--bg-subtle)',
                color: 'var(--text-secondary)',
                maxWidth: 86,
                whiteSpace: 'nowrap',
              }}
            >
              {KANBAN_COLUMNS.map((col) => (
                <option key={col} value={col}>
                  {col}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>
    </div>
  );
}

function DraggableTaskCard({ task, onOpenTask, onMoveStatus }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: task._id,
    data: { task },
  });

  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`kanban-card ${isDragging ? 'dragging' : ''}`}
      {...listeners}
      {...attributes}
    >
      <TaskCardContent task={task} onOpenTask={onOpenTask} onMoveStatus={onMoveStatus} />
    </div>
  );
}

function DroppableColumn({ status, tasks, onAddTask, onOpenTask, onMoveStatus }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <div ref={setNodeRef} className={`kanban-col ${isOver ? 'drop-over' : ''}`}>
      <div className="kanban-col-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <span className="badge-dot" style={{ background: COLUMN_DOT[status] }} />
          <span>{status}</span>
          <span
            className="mono"
            style={{
              fontSize: 11,
              color: 'var(--text-muted)',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border)',
              borderRadius: 10,
              padding: '0 6px',
            }}
          >
            {tasks.length}
          </span>
        </div>
        {onAddTask && (
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            style={{ width: 24, height: 24 }}
            onClick={() => onAddTask(status)}
            title={`Add task to ${status}`}
          >
            <Plus size={14} />
          </button>
        )}
      </div>

      <div className="kanban-col-body">
        {tasks.length === 0 ? (
          <div
            style={{
              padding: '18px 8px',
              textAlign: 'center',
              fontSize: 12,
              color: 'var(--text-muted)',
              border: '1px dashed var(--border)',
              borderRadius: 'var(--radius-md)',
            }}
          >
            Drop tasks here
          </div>
        ) : (
          tasks.map((task) => (
            <DraggableTaskCard
              key={task._id}
              task={task}
              onOpenTask={onOpenTask}
              onMoveStatus={onMoveStatus}
            />
          ))
        )}
      </div>
    </div>
  );
}

export function KanbanBoard({ tasks, onMoveTask, onAddTask }) {
  const navigate = useNavigate();
  const [activeTask, setActiveTask] = useState(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    })
  );

  const grouped = useMemo(() => {
    const map = {
      'To Do': [],
      'In Progress': [],
      'In Review': [],
      Done: [],
    };
    for (const t of tasks) {
      if (map[t.status]) map[t.status].push(t);
    }
    return map;
  }, [tasks]);

  const handleDragStart = (event) => {
    const t = tasks.find((item) => item._id === event.active.id);
    setActiveTask(t || null);
  };

  const handleDragEnd = (event) => {
    const { active, over } = event;
    setActiveTask(null);
    if (!over) return;

    const dragged = tasks.find((t) => t._id === active.id);
    if (!dragged) return;

    let targetStatus = KANBAN_COLUMNS.includes(over.id) ? over.id : null;
    if (!targetStatus) {
      const targetTask = tasks.find((t) => t._id === over.id);
      targetStatus = targetTask?.status || null;
    }

    if (targetStatus && targetStatus !== dragged.status) {
      onMoveTask(dragged._id, targetStatus);
    }
  };

  const openTask = (task) => navigate(`/tasks/${task._id}`);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="kanban-board">
        {KANBAN_COLUMNS.map((col) => (
          <DroppableColumn
            key={col}
            status={col}
            tasks={grouped[col]}
            onAddTask={onAddTask}
            onOpenTask={openTask}
            onMoveStatus={onMoveTask}
          />
        ))}
      </div>

      <DragOverlay>
        {activeTask ? (
          <div className="kanban-card" style={{ width: 260, boxShadow: 'var(--shadow-lg)' }}>
            <TaskCardContent task={activeTask} onOpenTask={() => {}} />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
