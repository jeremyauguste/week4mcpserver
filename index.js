// ============================================================
// Dev Notes MCP Server
// ============================================================
// This is an MCP (Model Context Protocol) server that lets an
// AI assistant save, list, and read developer notes stored as
// markdown files inside the "dev-notes" folder.
//
// MCP servers communicate over "transports". We use
// StdioServerTransport, which means the server reads requests
// from stdin and writes responses to stdout — the simplest
// option and the one most MCP clients (like Claude Code) expect.
// ============================================================

// --- Imports ------------------------------------------------

// McpServer  – the main class that handles registering tools
//              and routing incoming requests to the right handler.
// StdioServerTransport – connects McpServer to stdin/stdout so
//                        an MCP client can talk to it.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

// z (from Zod) – a schema validation library. MCP uses it to
// define what parameters each tool expects, so the client knows
// exactly what to send.
import { z } from "zod";

// Node built-ins for file system operations and path handling.
import fs from "fs/promises";
import path from "path";

// --- Configuration ------------------------------------------

// Resolve the "dev-notes" folder relative to this file's
// directory.  Using import.meta.url gives us the path of *this*
// file, which we convert to a directory and then join with
// "dev-notes".
const NOTES_DIR = path.join(
  path.dirname(new URL(import.meta.url).pathname),
  "dev-notes"
);

// --- Helper: ensure the notes folder exists -----------------

// We call this before every file operation so the server never
// crashes just because the folder was deleted.
async function ensureNotesDir() {
  await fs.mkdir(NOTES_DIR, { recursive: true });
}

// --- Create the MCP server ----------------------------------

// The first argument is a human-readable server info object.
// Clients may display the name and version to the user.
const server = new McpServer({
  name: "dev-notes",
  version: "1.0.0",
});

// ============================================================
// Tool 1: save_note
// ============================================================
// Takes a title and content, then writes them to a markdown
// file inside the dev-notes folder.  The filename is derived
// from the title (spaces become hyphens, lowercased) so it is
// filesystem-friendly.
// ============================================================

server.tool(
  // --- tool name (must be unique on this server) ---
  "save_note",

  // --- human-readable description for the AI client ---
  "Save a new note as a markdown file in the dev-notes folder",

  // --- parameter schema (Zod object) ---
  {
    title: z.string().describe("The title of the note"),
    content: z.string().describe("The body / content of the note"),
  },

  // --- handler function ---
  // The first argument is an object containing the validated
  // parameters that matched the schema above.
  async ({ title, content }) => {
    await ensureNotesDir();

    // Build a safe filename: lowercase, replace spaces with
    // hyphens, strip anything that is not a letter, digit, or
    // hyphen, and append ".md".
    const safeName =
      title
        .toLowerCase()
        .replace(/\s+/g, "-")
        .replace(/[^a-z0-9-]/g, "") + ".md";

    const filePath = path.join(NOTES_DIR, safeName);

    // Format the file with a markdown heading followed by the
    // content so each note is nicely readable on its own.
    const markdown = `# ${title}\n\n${content}\n`;

    await fs.writeFile(filePath, markdown, "utf-8");

    // Every tool handler must return an object with a "content"
    // array.  Each item has a "type" (usually "text") and the
    // actual data.  This is what the AI client sees as the
    // tool's response.
    return {
      content: [
        {
          type: "text",
          text: `Note saved as "${safeName}"`,
        },
      ],
    };
  }
);

// ============================================================
// Tool 2: list_notes
// ============================================================
// Returns every markdown file in the dev-notes folder along
// with its title (derived from the filename) and last-modified
// date.  Takes no parameters.
// ============================================================

server.tool(
  "list_notes",
  "List all saved notes with their titles and last-modified dates",

  // An empty object means this tool needs no parameters.
  {},

  async () => {
    await ensureNotesDir();

    // Read everything in the notes directory.
    const files = await fs.readdir(NOTES_DIR);

    // Keep only ".md" files.
    const mdFiles = files.filter((f) => f.endsWith(".md"));

    if (mdFiles.length === 0) {
      return {
        content: [{ type: "text", text: "No notes found." }],
      };
    }

    // For each markdown file, grab its stats (so we can show
    // the last-modified time) and build a summary line.
    const notes = await Promise.all(
      mdFiles.map(async (file) => {
        const stats = await fs.stat(path.join(NOTES_DIR, file));
        // Show the title without the ".md" extension and the
        // last-modified timestamp in a human-friendly format.
        const title = file.replace(/\.md$/, "");
        const modified = stats.mtime.toLocaleString();
        return `- ${title} (last modified: ${modified})`;
      })
    );

    return {
      content: [{ type: "text", text: notes.join("\n") }],
    };
  }
);

// ============================================================
// Tool 3: read_note
// ============================================================
// Takes a title, finds the corresponding markdown file, and
// returns its full contents.
// ============================================================

server.tool(
  "read_note",
  "Read the contents of a note by its title",

  {
    title: z.string().describe("The title of the note to read"),
  },

  async ({ title }) => {
    await ensureNotesDir();

    // Convert the title to the same safe-filename format used
    // by save_note so lookups are consistent.
    const safeName =
      title
        .toLowerCase()
        .replace(/\s+/g, "-")
        .replace(/[^a-z0-9-]/g, "") + ".md";

    const filePath = path.join(NOTES_DIR, safeName);

    try {
      const content = await fs.readFile(filePath, "utf-8");
      return {
        content: [{ type: "text", text: content }],
      };
    } catch {
      // If the file doesn't exist (or any other read error),
      // let the client know instead of crashing.
      return {
        content: [
          {
            type: "text",
            text: `No note found with title "${title}"`,
          },
        ],
      };
    }
  }
);

// ============================================================
// Tool 4: delete_note
// ============================================================
// Takes a title, finds the corresponding markdown file, and
// deletes it from the dev-notes folder.
// ============================================================

server.tool(
  "delete_note",
  "Delete a note by its title from the dev-notes folder",

  {
    title: z.string().describe("The title of the note to delete"),
  },

  async ({ title }) => {
    await ensureNotesDir();

    // Convert the title to the same safe-filename format used
    // by save_note so lookups are consistent.
    const safeName =
      title
        .toLowerCase()
        .replace(/\s+/g, "-")
        .replace(/[^a-z0-9-]/g, "") + ".md";

    const filePath = path.join(NOTES_DIR, safeName);

    try {
      await fs.unlink(filePath);
      return {
        content: [{ type: "text", text: `Note "${safeName}" deleted.` }],
      };
    } catch {
      return {
        content: [
          {
            type: "text",
            text: `No note found with title "${title}"`,
          },
        ],
      };
    }
  }
);

// ============================================================
// Tool 5: favorite_note
// ============================================================
// Toggles the favorite status of a note. Favorites are tracked
// in a "favorites.json" file inside the dev-notes folder so
// existing note files are not modified.
// ============================================================

const FAVORITES_FILE = path.join(NOTES_DIR, "favorites.json");

async function loadFavorites() {
  try {
    const data = await fs.readFile(FAVORITES_FILE, "utf-8");
    return JSON.parse(data);
  } catch {
    return [];
  }
}

async function saveFavorites(favorites) {
  await fs.writeFile(FAVORITES_FILE, JSON.stringify(favorites, null, 2), "utf-8");
}

server.tool(
  "favorite_note",
  "Toggle the favorite status of a note by its title",

  {
    title: z.string().describe("The title of the note to favorite or unfavorite"),
  },

  async ({ title }) => {
    await ensureNotesDir();

    // Verify the note exists first.
    const safeName =
      title
        .toLowerCase()
        .replace(/\s+/g, "-")
        .replace(/[^a-z0-9-]/g, "") + ".md";

    const filePath = path.join(NOTES_DIR, safeName);

    try {
      await fs.access(filePath);
    } catch {
      return {
        content: [{ type: "text", text: `No note found with title "${title}"` }],
      };
    }

    // Toggle the favorite status.
    const favorites = await loadFavorites();
    const index = favorites.indexOf(safeName);

    if (index === -1) {
      favorites.push(safeName);
      await saveFavorites(favorites);
      return {
        content: [{ type: "text", text: `"${safeName}" added to favorites.` }],
      };
    } else {
      favorites.splice(index, 1);
      await saveFavorites(favorites);
      return {
        content: [{ type: "text", text: `"${safeName}" removed from favorites.` }],
      };
    }
  }
);

// ============================================================
// Tool 6: list_favorites
// ============================================================
// Reads favorites.json and lists all favorited notes along
// with their last-modified dates.
// ============================================================

server.tool(
  "list_favorites",
  "List all favorited notes from the dev-notes folder",

  {},

  async () => {
    await ensureNotesDir();

    const favorites = await loadFavorites();

    if (favorites.length === 0) {
      return {
        content: [{ type: "text", text: "No favorited notes found." }],
      };
    }

    // For each favorited file, verify it still exists and grab
    // its last-modified date.
    const results = await Promise.all(
      favorites.map(async (file) => {
        const filePath = path.join(NOTES_DIR, file);
        try {
          const stats = await fs.stat(filePath);
          const title = file.replace(/\.md$/, "");
          const modified = stats.mtime.toLocaleString();
          return `- ${title} (last modified: ${modified})`;
        } catch {
          // Note was favorited but the file no longer exists.
          return `- ${file.replace(/\.md$/, "")} (file missing)`;
        }
      })
    );

    return {
      content: [{ type: "text", text: results.join("\n") }],
    };
  }
);

// --- Start the server ---------------------------------------

// 1. Create a StdioServerTransport – this wires stdin/stdout
//    to the MCP protocol so the client can communicate with us.
// 2. Call server.connect() to begin listening for requests.

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // The server is now running and waiting for MCP messages on
  // stdin.  It will keep running until the client disconnects.
}

main();
