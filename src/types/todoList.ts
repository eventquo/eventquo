export interface TodoList {
  id: string;
  org_id: string;
  name: string;
  list_type: "system" | "custom";
  system_key: string | null;
  icon: string;
  color: string;
  sort_order: number;
  created_by: string;
  created_at: string;
  updated_at: string;
  task_count?: number;
}

export interface Todo {
  id: string;
  title: string;
  description: string | null;
  priority: string;
  status: string;
  due_date: string | null;
  assigned_to: string | null;
  client_id: string | null;
  completion_notes: string | null;
  created_by: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  list_id: string | null;
  batch_count?: number;
  action_type?: string;
  action_subject?: string;
  action_body?: string;
  action_recipient?: string;
  parent_todo_id?: string | null;
  flow_step_id?: string | null;
  trip_id?: string | null;
  source?: string;
  // Virtual fields for event todos
  _source?: "event_todo";
  _real_id?: string;
  _trip_name?: string;
  _category?: string;
}
