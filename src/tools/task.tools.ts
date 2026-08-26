import { Tool } from "@modelcontextprotocol/sdk/types.js";
import { ClickUpTask } from "../types.js";
import { ClickUpService } from "../services/clickup.service.js"; // Needed for handler types/access
import { logger } from "../logger.js";

// Schemas (Copied from original index.ts for relevance)
const commonIdDescription =
  "The unique identifier for the resource in ClickUp.";

const taskSchema = {
  type: "object",
  properties: {
    name: {
      type: "string",
      description: "The name of the task to be created.",
    },
    description: {
      type: "string",
      description:
        "A detailed description of the task as PLAIN TEXT (markdown is shown raw). For formatted content use markdown_description instead.",
    },
    markdown_description: {
      type: "string",
      description:
        "Task description in ClickUp Flavored Markdown — rendered formatted (headings, lists, bold, links). Takes precedence over description; provide one or the other, not both.",
    },
    assignees: {
      type: "array",
      items: { type: "string" },
      description:
        "ClickUp user IDs as strings (e.g., ['113417383']). On UPDATE this is the FULL desired assignee set — the server computes add/rem against current assignees (a user missing from the list is UNASSIGNED).",
    },
    status: {
      type: "string",
      description:
        "The target status for the task. This string must exactly match an existing status name in the target ClickUp list (e.g., 'Open', 'in progress', 'Client Review'). Statuses are case-sensitive. If unsure, verify available statuses in the list.",
    },
    priority: {
      type: "number",
      description:
        "Task priority level. Must be a number: 1 for Urgent, 2 for High, 3 for Normal, or 4 for Low. These correspond to ClickUp's standard priority flags.",
    },
    due_date: {
      type: "number",
      description:
        "The due date and time for the task, represented as the total number of milliseconds since the Unix epoch (January 1, 1970, 00:00:00 UTC). Example: 1672531200000 for Jan 1, 2023 00:00:00 UTC.",
    },
    time_estimate: {
      type: "number",
      description:
        "Estimated time to complete the task, in milliseconds. Example: 3600000 for 1 hour (60 * 60 * 1000).",
    },
    tags: {
      type: "array",
      items: { type: "string" },
      description:
        "Array of tag names. On UPDATE this is the FULL desired tag set — synced via the per-tag endpoints (a tag missing from the list is REMOVED from the task).",
    },
  },
  required: ["name"],
};

// Tool Definitions
export const getTaskTool: Tool = {
  name: "clickup_get_task",
  description:
    "Retrieve a single ClickUp task with full details (description/body, status, assignees, tags, priority, custom fields).",
  inputSchema: {
    type: "object",
    properties: {
      task_id: {
        type: "string",
        description:
          "The identifier of the task. Use the internal ID, or a custom ID (e.g. 'ABC-123') together with custom_task_ids=true and team_id.",
      },
      include_markdown_description: {
        type: "boolean",
        description:
          "If true, include the task description rendered as Markdown (markdown_description field).",
      },
      include_subtasks: {
        type: "boolean",
        description: "If true, include subtasks of the task.",
      },
      custom_task_ids: {
        type: "boolean",
        description:
          "Set true when task_id is a custom ID (e.g. 'ABC-123'). Requires team_id.",
      },
      team_id: {
        type: "string",
        description: "Workspace (Team) ID. Required when custom_task_ids is true.",
      },
    },
    required: ["task_id"],
  },
};

export const createTaskTool: Tool = {
  name: "clickup_create_task",
  description: "Create a new task in ClickUp workspace",
  inputSchema: {
    type: "object",
    properties: {
      list_id: {
        type: "string",
        description:
          "The unique string identifier of the ClickUp list where the task will be created. This field is mandatory.",
      },
      name: {
        type: "string",
        description:
          "The name of the task to be created. This field is mandatory.",
      },
      description: taskSchema.properties.description,
      markdown_description: taskSchema.properties.markdown_description,
      parent: {
        type: "string",
        description:
          "Task id of the parent task (e.g. an epic's internal id like '86ey391kv', NOT the VLT-#### custom id) — creates this task as its SUBTASK in the same list.",
      },
      assignees: taskSchema.properties.assignees,
      status: taskSchema.properties.status,
      priority: taskSchema.properties.priority,
      due_date: taskSchema.properties.due_date,
      time_estimate: taskSchema.properties.time_estimate,
      tags: taskSchema.properties.tags,
    },
    required: ["list_id", "name"],
  },
  outputSchema: {
    type: "object",
    properties: {
      task: {
        type: "object",
        properties: {
          id: { type: "string" },
          name: { type: "string" },
          status: { 
            type: "object",
            properties: {
              id: { type: "string" },
              status: { type: "string" },
              color: { type: "string" },
              orderindex: { type: "number" },
              type: { type: "string" }
            },
            additionalProperties: true
          }
        },
        additionalProperties: true
      }
    },
    description: "An object containing the created task object in the 'task' property.",
  },
};

export const updateTaskTool: Tool = {
  name: "clickup_update_task",
  description: "Update an existing task in ClickUp",
  inputSchema: {
    type: "object",
    properties: {
      task_id: {
        type: "string",
        description:
          "The unique string identifier of the ClickUp task to be updated.",
      },
      ...taskSchema.properties,
    },
    required: ["task_id"],
  },
  outputSchema: {
    type: "object",
    properties: {
      task: {
        type: "object",
        properties: {
          id: { type: "string" },
          name: { type: "string" },
          status: { 
            type: "object",
            properties: {
              id: { type: "string" },
              status: { type: "string" },
              color: { type: "string" },
              orderindex: { type: "number" },
              type: { type: "string" }
            },
            additionalProperties: true
          }
        },
        additionalProperties: true
      }
    },
    description: "An object containing the updated task object in the 'task' property.",
  },
};

// Handler Functions
// These functions now accept the ClickUpService instance

export async function handleGetTask(
  clickUpService: ClickUpService,
  args: Record<string, unknown>,
) {
  const taskId = args.task_id as string;
  if (!taskId || typeof taskId !== "string") {
    throw new Error("task_id is required and must be a string.");
  }
  if (args.custom_task_ids && !args.team_id) {
    throw new Error("team_id is required when custom_task_ids is true.");
  }
  logger.info(`Handling tool call: ${getTaskTool.name} for task ${taskId}`);
  const task = await clickUpService.taskService.getTask(taskId, {
    custom_task_ids: args.custom_task_ids as boolean | undefined,
    team_id: args.team_id as string | undefined,
    include_subtasks: args.include_subtasks as boolean | undefined,
    include_markdown_description: args.include_markdown_description as
      | boolean
      | undefined,
  });
  return {
    content: [{ type: "text", text: JSON.stringify(task, null, 2) }],
    structuredContent: { task },
  };
}

// Interface for arguments expected by createTaskTool, based on its inputSchema
interface CreateTaskToolArgs {
  list_id: string;
  name: string;
  // All other fields are now optional for this test phase
  description?: string;
  markdown_description?: string;
  parent?: string;
  assignees?: string[];
  status?: string;
  priority?: number;
  due_date?: number;
  time_estimate?: number;
  tags?: string[];
  [key: string]: any;
}

export async function handleCreateTask(
  clickUpService: ClickUpService,
  args: Record<string, unknown>,
) {
  const toolArgs = args as CreateTaskToolArgs; // Cast to our defined interface

  // Basic validation for schema-defined required fields
  if (!toolArgs.list_id || typeof toolArgs.list_id !== "string") {
    throw new Error("List ID is required and must be a string.");
  }
  if (!toolArgs.name || typeof toolArgs.name !== "string") {
    throw new Error("Task name is required and must be a string.");
  }

  logger.info(
    `Handling tool call: ${createTaskTool.name} for list ${toolArgs.list_id}`,
  );

  // Construct the payload for ClickUpService, performing necessary transformations
  const servicePayload: any = {
    list_id: toolArgs.list_id,
    name: toolArgs.name,
    // No other fields will be set from toolArgs in this minimal test
  };

  // Optional fields from toolArgs, mapped to servicePayload
  if (toolArgs.description !== undefined)
    servicePayload.description = toolArgs.description;
  if (toolArgs.markdown_description !== undefined) {
    // ClickUp API historically accepted markdown_description and currently
    // documents markdown_content; send both aliases — unknown keys are ignored.
    servicePayload.markdown_description = toolArgs.markdown_description;
    servicePayload.markdown_content = toolArgs.markdown_description;
  }
  if (toolArgs.parent !== undefined) servicePayload.parent = toolArgs.parent;
  if (toolArgs.assignees !== undefined)
    servicePayload.assignees = toolArgs.assignees;
  if (toolArgs.status !== undefined) servicePayload.status = toolArgs.status;
  if (toolArgs.priority !== undefined)
    servicePayload.priority = toolArgs.priority;
  if (toolArgs.due_date !== undefined)
    servicePayload.due_date = String(toolArgs.due_date);
  if (toolArgs.time_estimate !== undefined)
    servicePayload.time_estimate = String(toolArgs.time_estimate);
  if (toolArgs.tags !== undefined) servicePayload.tags = toolArgs.tags;

  try {
    const response = await clickUpService.taskService.createTask(servicePayload);
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(response, null, 2),
        },
      ],
      structuredContent: { task: response },
    };
  } catch (error) {
    logger.error(`Error in ${createTaskTool.name}:`, error);
    throw error instanceof Error ? error : new Error("Failed to create task");
  }
}

// Interface for arguments expected by updateTaskTool, based on its inputSchema
interface UpdateTaskToolArgs {
  task_id: string;
  name?: string;
  description?: string;
  markdown_description?: string;
  assignees?: string[];
  status?: string;
  priority?: number;
  due_date?: number; // As per schema: number (milliseconds)
  time_estimate?: number; // As per schema: number (milliseconds)
  tags?: string[];
  // Allow other properties from taskSchema if they are added there
  [key: string]: any;
}

export async function handleUpdateTask(
  clickUpService: ClickUpService,
  args: Record<string, unknown>,
) {
  const toolArgs = args as UpdateTaskToolArgs; // Cast to our defined interface

  if (!toolArgs.task_id || typeof toolArgs.task_id !== "string") {
    throw new Error("Task ID is required and must be a string.");
  }

  const { task_id, ...updateDataFromToolArgs } = toolArgs;

  // Construct the payload for ClickUpService, performing necessary transformations
  const servicePayloadUpdate: any = {};

  // Map defined fields from toolArgs to servicePayloadUpdate
  if (updateDataFromToolArgs.name !== undefined)
    servicePayloadUpdate.name = updateDataFromToolArgs.name;
  if (updateDataFromToolArgs.description !== undefined)
    servicePayloadUpdate.description = updateDataFromToolArgs.description;
  if (updateDataFromToolArgs.markdown_description !== undefined) {
    servicePayloadUpdate.markdown_description =
      updateDataFromToolArgs.markdown_description;
    servicePayloadUpdate.markdown_content =
      updateDataFromToolArgs.markdown_description;
  }
  if (updateDataFromToolArgs.status !== undefined)
    servicePayloadUpdate.status = updateDataFromToolArgs.status;
  if (updateDataFromToolArgs.priority !== undefined)
    servicePayloadUpdate.priority = updateDataFromToolArgs.priority;

  // assignees and tags need SET semantics against the current task state:
  // PUT /task silently ignores a flat `assignees` list (it wants {add, rem})
  // and ignores `tags` entirely (tags only change via the per-tag endpoints).
  const wantsAssignees = updateDataFromToolArgs.assignees !== undefined;
  const wantsTags = updateDataFromToolArgs.tags !== undefined;
  let currentTask: any = null;
  if (wantsAssignees || wantsTags) {
    currentTask = await clickUpService.taskService.getTask(task_id, {});
  }

  if (wantsAssignees) {
    const desired = (updateDataFromToolArgs.assignees as string[]).map((a) =>
      Number(a),
    );
    const current: number[] = (currentTask?.assignees || []).map((a: any) =>
      Number(a.id),
    );
    servicePayloadUpdate.assignees = {
      add: desired.filter((id) => !current.includes(id)),
      rem: current.filter((id) => !desired.includes(id)),
    };
  }

  let tagsToAdd: string[] = [];
  let tagsToRemove: string[] = [];
  if (wantsTags) {
    const desiredTags = updateDataFromToolArgs.tags as string[];
    const currentTags: string[] = (currentTask?.tags || []).map(
      (t: any) => t.name,
    );
    tagsToAdd = desiredTags.filter((t) => !currentTags.includes(t));
    tagsToRemove = currentTags.filter((t) => !desiredTags.includes(t));
  }

  // Convert numeric timestamps from schema to string for ClickUpTask type
  if (updateDataFromToolArgs.due_date !== undefined) {
    servicePayloadUpdate.due_date = String(updateDataFromToolArgs.due_date);
  }
  if (updateDataFromToolArgs.time_estimate !== undefined) {
    servicePayloadUpdate.time_estimate = String(
      updateDataFromToolArgs.time_estimate,
    );
  }

  // Ensure there's something to update
  if (
    Object.keys(servicePayloadUpdate).length === 0 &&
    tagsToAdd.length === 0 &&
    tagsToRemove.length === 0
  ) {
    throw new Error("No fields provided to update the task.");
  }

  logger.info(`Handling tool call: ${updateTaskTool.name} for task ${task_id}`);
  try {
    // Apply tag diffs first so the PUT response (or the fallback re-fetch)
    // reflects the final state.
    for (const tag of tagsToAdd)
      await clickUpService.taskService.addTagToTask(task_id, tag);
    for (const tag of tagsToRemove)
      await clickUpService.taskService.removeTagFromTask(task_id, tag);

    const response =
      Object.keys(servicePayloadUpdate).length > 0
        ? await clickUpService.taskService.updateTask(
            task_id,
            servicePayloadUpdate,
          )
        : await clickUpService.taskService.getTask(task_id, {});
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(response, null, 2),
        },
      ],
      structuredContent: { task: response },
    };
  } catch (error) {
    logger.error(`Error in ${updateTaskTool.name}:`, error);
    throw error instanceof Error ? error : new Error("Failed to update task");
  }
}
