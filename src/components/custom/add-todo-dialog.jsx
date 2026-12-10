import { useMemo, useState } from 'react';
import { useCurrentUser, useStore } from '@/lib/store';
import { getCurrentClasses } from '@/lib/insights';
import { googleCalendarUrl } from '@/lib/calendar-export';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetFooter,
} from '@/components/ui/sheet';
import { Calendar } from '@/components/ui/calendar';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Calendar as CalendarIcon, ExternalLink } from 'lucide-react';
import { cn } from '@/lib/utils';

const NO_CLASS = '__none__';

const pad = (n) => String(n).padStart(2, '0');

/**
 * Add a task, or edit one when `todo` is given. A task can optionally belong to
 * one of the current classes.
 */
export default function AddTodoDialog({ open, onOpenChange, todo = null }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:w-96 px-6 py-6">
        {/* Sheet content unmounts when closed, so the form starts fresh each open. */}
        <TodoForm key={todo?.id || 'new'} todo={todo} onDone={() => onOpenChange(false)} />
      </SheetContent>
    </Sheet>
  );
}

function TodoForm({ todo, onDone }) {
  const onOpenChange = () => onDone();
  const user = useCurrentUser();
  const { addTodo, updateTodo, removeTodo } = useStore();
  const classes = useMemo(() => getCurrentClasses(user).classes, [user]);
  const initialDate = todo?.dueDate ? new Date(todo.dueDate) : null;
  const [title, setTitle] = useState(todo?.title || '');
  const [classKey, setClassKey] = useState(todo?.classKey || NO_CLASS);
  const [dueDate, setDueDate] = useState(initialDate);
  const [time, setTime] = useState(
    initialDate ? `${pad(initialDate.getHours())}:${pad(initialDate.getMinutes())}` : '12:00'
  );

  const buildDueDate = () => {
    if (!dueDate) return null;
    const [hours, minutes] = time.split(':').map(Number);
    const date = new Date(dueDate);
    date.setHours(hours || 0, minutes || 0, 0, 0);
    return date;
  };

  const handleSave = () => {
    if (!title.trim()) return;
    const fields = {
      title: title.trim(),
      dueDate: buildDueDate(),
      classKey: classKey === NO_CLASS ? undefined : classKey,
    };
    if (todo) updateTodo(todo.id, fields);
    else addTodo({ ...fields, completed: false });
    onOpenChange(false);
  };

  const handleDelete = () => {
    if (todo) removeTodo(todo.id);
    onOpenChange(false);
  };

  const className = classes.find((c) => c.key === classKey)?.name;
  const gcalUrl = todo && buildDueDate()
    ? googleCalendarUrl({ title: title.trim() || todo.title, start: buildDueDate(), details: className })
    : null;

  return (
      <>
        <SheetHeader>
          <SheetTitle>{todo ? 'Edit task' : 'New task'}</SheetTitle>
        </SheetHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1">
            <Label htmlFor="todo-title">Title</Label>
            <Input
              id="todo-title"
              placeholder="What needs doing?"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSave();
              }}
              autoFocus
            />
          </div>

          {classes.length > 0 && (
            <div className="space-y-1">
              <Label>Class</Label>
              <Select value={classKey} onValueChange={setClassKey}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="None" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_CLASS}>None</SelectItem>
                  {classes.map((c) => (
                    <SelectItem key={c.key} value={c.key}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-1">
            <Label>Due</Label>
            <div className="flex gap-2">
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      'flex-1 justify-start text-left font-normal',
                      !dueDate && 'text-muted-foreground'
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {dueDate
                      ? dueDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' })
                      : 'No date'}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar mode="single" selected={dueDate} onSelect={setDueDate} />
                </PopoverContent>
              </Popover>
              {dueDate && (
                <Input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="flex-1"
                />
              )}
            </div>
            {dueDate && (
              <button
                type="button"
                onClick={() => setDueDate(null)}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Clear date
              </button>
            )}
          </div>

          {gcalUrl && (
            <a
              href={gcalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              <ExternalLink className="size-3" /> Add to Google Calendar
            </a>
          )}
        </div>

        <SheetFooter className="flex-row justify-between sm:justify-between">
          {todo ? (
            <Button variant="ghost" className="text-destructive" onClick={handleDelete}>Delete</Button>
          ) : <span />}
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={!title.trim()}>{todo ? 'Save' : 'Add'}</Button>
          </div>
        </SheetFooter>
      </>
  );
}
