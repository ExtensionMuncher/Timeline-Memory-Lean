# Timeline Memory - Lean Edition

Timeline Memory is a SillyTavern extension that divides long chats into summarized chapters, stores the exact message range behind each chapter, and gives the main model a way to retrieve the original chapter history when compact summaries are not enough.

This package is a **streamlined custom build** of the original [Timeline Memory](https://github.com/unkarelian/timeline-memory) extension. It keeps the chapter timeline, Arc Analyzer, direct chapter-query tools, timeline injection, presets, and data compatibility while removing unrelated utilities, abandoned systems, automatic retrieval workflows, loading-screen entertainment, and legacy code.

The intended workflow is:

> Create a chapter endpoint → review its summary → inject the compact timeline → query the original chapter only when exact details are needed.

## Features

- **Chapter Timeline** — Store chronological chapter summaries with their original message ranges.
- **Manual Chapter Creation** — End a chapter from a message button or slash command.
- **Arc Analyzer** — Ask an AI model to suggest natural chapter endpoints, then approve the ones you want.
- **Long-Chapter Chunking** — Split oversized chapters into smaller summary jobs and combine the results.
- **Editable Summaries** — Correct, expand, or re-summarize stored chapter summaries.
- **Hidden Summarized Messages** — Optionally remove completed chapter messages from ordinary visible context without deleting them.
- **Direct Chapter Queries** — Let the main model query one chapter or a narrow chapter range through function tools.
- **Inject at Depth** — Automatically place timeline information into the active generation context.
- **Custom Prompts and Presets** — Maintain separate configurations for summarization, chapter queries, and Arc Analyzer.
- **Configuration Backup** — Export and import retained settings and all supported presets.
- **Interactive Tutorial** — Includes desktop and mobile layouts.
- **Spanish Localization** — English remains the fallback language.

## Requirements

- SillyTavern 1.13.0 or newer
- SillyTavern Connection Manager support
- At least one saved Connection Profile for chapter summarization
- A tool-capable main model/API configuration when using direct chapter-query tools

Summarization, chapter queries, and Arc Analyzer may each use a different Connection Profile.

## Installation

1. Open SillyTavern's **Extensions** panel.
2. Install this build from its ZIP, or place the `timeline-memory` folder in:

   ```text
   public/scripts/extensions/third-party/
   ```

3. Reload SillyTavern.
4. Open **Timeline Memory** in Extension Settings.
5. Select profiles for Summarization, Chapter Query, and Arc Analyzer.
6. Enable **End Chapter** under Message Buttons.
7. Enable **Timeline Injection**, or place the available macros manually in your prompt stack.

Installing the upstream repository instead of this package will restore the original feature set that this build removes.

## Quick Start

1. **Choose a Summarization Profile.** Summary quality directly affects long-term continuity.
2. **Create a chapter.** Press the chapter-end button on a message, run `/chapter-end`, or approve an Arc Analyzer suggestion.
3. **Review the stored summary.** Correct names, chronology, relationships, and missing developments before relying on it.
4. **Enable timeline injection.** The compact chapter timeline can then enter future prompts automatically.
5. **Enable chapter-query tools.** The main model can retrieve original chapter messages when a scene depends on an exact older detail.

# Core Concepts

## Chapters

A chapter is a contiguous range of chat messages with:

- a generated or manually edited summary
- a starting message ID
- an ending message ID

The ending message is also marked as a chapter endpoint. The next chapter begins after the latest stored endpoint.

## Timeline

The timeline is the chronological list of all stored chapters for the active chat. It is saved in that chat's metadata and can be inserted through `{{timeline}}` or the built-in injection system.

The timeline is intentionally compact. It preserves broad continuity while leaving the full original chapter history available for targeted queries.

## Direct Recall

Chapter summaries are not expected to preserve every detail. When the active scene depends on something precise, the main model can call a chapter-query tool. Timeline Memory then sends the selected chapter's stored summary and original messages to the configured Chapter Query Profile.

This build does **not** run a separate planner to decide what to retrieve. The main model chooses whether a chapter query is useful.

## Connection Profiles

The extension uses Connection Manager profiles for its internal model calls:

| Profile | Purpose |
|---|---|
| **Summarization Profile** | Creates new chapter summaries and re-summaries |
| **Chapter Query Profile** | Answers questions using original chapter messages |
| **Arc Analyzer Profile** | Suggests natural chapter endpoints |

A single profile may be reused for all three tasks.

# Features Guide

## Chapter Management

### Manual Chapter Creation

Enable **End Chapter** to display a stop button on chat messages.

Pressing the button:

1. finds the previous chapter endpoint, or the start of the chat
2. collects the new chapter's message range
3. applies applicable SillyTavern regex processing
4. sends the range to the selected Summarization Profile
5. stores the summary and message boundaries
6. marks the chosen message as the endpoint
7. refreshes the timeline injection and summary library

A completed endpoint displays as a checked marker. Removing that marker removes its timeline record and, when hiding is enabled, restores the chapter's messages to normal visibility.

### Arc Analyzer

Arc Analyzer reads only the **current unsummarized chapter range** and proposes narrative boundaries such as:

- completed story beats
- decisions or turning points
- resolved conflicts
- scene changes
- transitions into a new phase

Each proposal includes a title, brief arc summary, ending message ID, approximate length, and justification. Endpoint IDs are validated against the exact current-chapter transcript sent to the analyzer, so IDs from earlier timeline summaries are rejected.

For unusually large current chapters, Arc Analyzer keeps the largest recent transcript window that fits the available context and warns before sending the request. The normal chapter summarizer still summarizes the full chapter range when an endpoint is approved.

Arc Analyzer does not create chapters automatically. Select **Create Chapter Here** on a proposal to run the normal chapter-summarization process at that endpoint.

Results are cached for the active chat and browser session. Reopening the analyzer can resume the existing suggestions; **Re-analyze** performs a new model call.

### Viewing and Editing Summaries

The **Summaries** section shows every chapter stored for the active chat.

From it you can:

- view the chapter number and message range
- edit a summary inline
- open a larger fullscreen editor
- save manual corrections
- re-summarize the original chapter range
- remove the latest chapter

Re-summarizing does not move the chapter endpoint. It uses the chapter's original messages and only earlier chapter summaries as continuity reference, preventing later chapters from contaminating an older summary.

Manual corrections are recommended whenever the summarizer misstates a name, relationship, event, motivation, or chronology.

## Chapter Summarization

Summarization uses independently editable system and user prompts. The default configuration is designed to produce a compact story map focused on:

- major plot developments
- character decisions and turning points
- changes in goals or motivations
- important relationship developments
- conflicts introduced or resolved
- major shifts in setting, direction, or tone

### Long-Chapter Chunking

When the selected chapter exceeds the available model context, Timeline Memory:

1. divides it into smaller chunks
2. summarizes each chunk
3. combines the intermediate summaries
4. generates one final chapter summary

If a chunk fails, the extension offers Retry or Cancel instead of silently storing an incomplete result.

**Add chunk summaries as a comment when chunking is required** inserts intermediate summaries into the chat as a collapsible comment.

**Max Requests per Minute** rate-limits multi-call summary jobs. Set it to `0` to disable throttling.

## Hide Summarized Messages

**Hide Summarized Messages** is enabled by default.

After a chapter is summarized successfully, its messages are marked as system messages so they no longer occupy ordinary visible RP context. They are not deleted and remain available to Timeline Memory for:

- re-summarization
- direct chapter queries
- full chapter-content macros

Disable this option when completed chapter messages should remain visible and continue entering the normal SillyTavern context.

## Direct Chapter-Query Tools

Enable **Tool/Function Calls for Chapter Queries** to register two tools for the main model.

### `query_timeline_chapter`

Use when exact dialogue, actions, reactions, or scene details from a known chapter are missing or unclear in compressed narrative context or chapter summaries. Do not guess chapter numbers. The request includes:

- the stored chapter summary
- the complete original chapter messages
- the model's question

### `query_timeline_chapters`

Use when the needed event, conversation, sequence of actions, or development spans multiple known chapters. Request only the smallest relevant contiguous range and do not guess chapter numbers.

Both tools send the stored original chapter messages, including hidden messages, to the configured Chapter Query Profile. The query path does not apply prompt regexes to the source messages or expand literal macros inside the transcript. The main model receives the query model’s answer, not an automatic full transcript dump. Ask for verbatim source quotations when exact wording matters. Neither tool changes stored chat messages or requires a duplicate archive. Narrative Compressor can reduce the active generation context without altering this source history, provided the original chat messages and chapter boundaries remain intact.

**Max Chapters per Query** limits the size of a range request. The default is `3`; set it to `0` for no extension-enforced limit.

Direct queries are useful for details such as:

- what a character knew at a particular time
- the precise circumstances of an earlier conflict
- unresolved promises, clues, plans, or threats
- chronology across a small chapter range

The tools are not stealth tools. Their calls and results may be visible in the chat/tool interface, depending on the active SillyTavern configuration.

## Inject at Depth

**Enable Timeline Injection** inserts a configurable Timeline Memory packet into the main generation context.

Available controls:

- **Injection Depth** — where the packet is placed relative to recent messages
- **Injection Role** — System, User, or Assistant
- **Injection Prompt Template** — the exact content and macros used

Timeline injection is temporarily suppressed while Timeline Memory performs its own summarization, chapter-query, or Arc Analyzer request. This prevents the extension from recursively feeding its own injected packet into internal calls.

## Prompts and Presets

Separate prompt and preset families remain for:

- Summarization
- Chapter Query
- Arc Analyzer

Each preset category supports:

- Apply
- Save
- Update
- Delete
- Export
- Import

Individual preset exports omit the selected Connection Profile so the prompt configuration remains portable.

**Export All** saves supported settings and every retained preset in all three categories. **Import All** restores them after confirmation and refreshes the relevant UI, tools, and injection state.

## Tutorial and Localization

The built-in tutorial covers:

- Connection Profiles
- manual chapter creation
- Arc Analyzer
- summary review and repair
- direct chapter queries
- timeline injection
- macros
- presets and configuration backup
- slash commands

The tutorial includes a desktop interface and a separate compact mobile layout with touch-friendly navigation and viewport-aware scrolling.

English is the fallback language. Spanish localization is included for the retained UI and tutorial.

# Macros

| Macro | Output |
|---|---|
| `{{timeline}}` | Structured JSON containing all chapter summaries and message ranges |
| `{{chapter}}` | Full original contents of every stored chapter |
| `{{chapterSummary}}` | All stored summaries with chapter headings |
| `{{chapterHistory}}` | Currently visible chat history as structured JSON |
| `{{lastMessageId}}` | Current final message index |
| `{{firstIncludedMessageId}}` | First message after the latest chapter endpoint |

`{{chapter}}` and `{{chapterHistory}}` can become extremely large. They are intended for specialized prompts, not routine injection.

The original `{{timelineResponses}}` macro is not supported because Timeline Fill was removed.

# Slash Commands

## Chapter Management

| Command | Function |
|---|---|
| `/chapter-end [message ID]` | Creates a chapter ending at the selected message; defaults to the latest message |
| `/timeline-undo [message ID]` | Removes the chapter endpoint and timeline entry associated with that message |
| `/timeline-remove chapter=N` | Removes a stored chapter by one-based chapter number |
| `/timeline-migrate` | Converts supported older timeline formats |

`/timeline-remove` aliases:

- `/chapter-remove`
- `/remove-chapter`

`/chapter-end` supports:

- `profile=NAME` — temporary Summarization Profile override
- `quiet=true` — suppress progress and completion toasts

## Summary Review

| Command | Function |
|---|---|
| `/chapter-summary N` | Returns the stored summary for chapter `N` |
| `/resummarize chapter=N` | Re-generates a chapter summary without moving its endpoint |

`/resummarize` supports:

- `profile=NAME`
- `quiet=true`

## Analysis

| Command | Function |
|---|---|
| `/arc-analyze` | Generates or resumes Arc Analyzer endpoint suggestions |

`/arc-analyze` supports `profile=NAME` as a temporary profile override.

# Configuration Reference

## General Settings

| Setting | Function |
|---|---|
| **Start Tutorial** | Opens the interactive tutorial |
| **Enable Tool/Function Calls for Chapter Queries** | Registers or unregisters the direct chapter-query tools |
| **Export All / Import All** | Backs up or restores supported settings and retained presets |

## Arc Analyzer

| Setting | Function |
|---|---|
| **Arc Analyzer Profile** | Selects the profile used for endpoint analysis |
| **Analyze Arcs** | Runs or resumes the analyzer popup |
| **Arc Analyzer Preset** | Applies a saved analyzer prompt configuration |
| **Arc Analyzer System/User Prompt** | Controls endpoint selection and output formatting |

## Message Buttons

| Setting | Function |
|---|---|
| **End Chapter** | Shows or removes the chapter-end button on chat messages |

## API Connection Profiles

| Setting | Function |
|---|---|
| **Summarization Profile** | Used for new summaries and re-summaries |
| **Chapter Query Profile** | Used to answer direct chapter queries |
| **Max Requests per Minute** | Throttles multi-call summarization; `0` disables the limit |
| **Max Chapters per Query** | Limits range queries; `0` removes the limit |

## Chapter Settings

| Setting | Function |
|---|---|
| **Hide Summarized Messages** | Marks successfully summarized chapter messages as system messages |
| **Add chunk summaries as a comment** | Inserts intermediate chunk summaries when chunking occurs |

## Inject at Depth

| Setting | Function |
|---|---|
| **Enable Timeline Injection** | Enables automatic timeline prompt injection |
| **Injection Depth** | Controls placement relative to recent messages |
| **Injection Role** | Selects System, User, or Assistant |
| **Injection Prompt Template** | Controls injected content and macro use |

# Updating and Existing Chat Data

This build retains the original extension ID and core chapter-storage format.

Existing data remains compatible:

- chapter summaries remain in `chatMetadata.timeline`
- endpoint markers remain in `message.extra.rmr_chapter`
- manually edited summaries and message ranges remain intact
- messages hidden by chapter summarization remain stored in the chat

Installing this build does not run a chapter deletion or timeline reset.

Settings and metadata belonging only to removed systems may remain as harmless orphaned data. The streamlined build no longer reads, displays, injects, or updates them. Old Timeline Fill results, for example, are ignored.

Use SillyTavern's normal chat export or backup tools before replacing extension builds or heavily editing old chat history.

## Supported Timeline Migration

`/timeline-migrate` supports:

- older plaintext chapter lists in the expected `Chapter N (Messages X-Y)` format
- structured chapter entries containing obsolete timestamps

It converts supported plaintext records into the current structured format and removes obsolete timestamp fields.

# Changes From the Original Extension

The original project combined chapter memory with several automatic retrieval systems, lorebook management, loading-screen media, games, and general chat-cleanup utilities. This build is organized around the original extension's actual chapter-timeline foundation while removing those additional systems. The upstream README documents the original feature set and structure. See the original project for historical context: <https://github.com/unkarelian/timeline-memory>.

## Earlier Custom Fixes Preserved

Before the feature reduction, the custom source used for this build already included fixes and hardening beyond the upstream base:

- **Startup injection guard** — timeline data can load before settings without attempting to build an injection from unavailable configuration.
- **Corrupted prompt-value recovery** — JavaScript `undefined`/`null` values and the literal strings `"undefined"`/`"null"` are replaced with valid defaults instead of appearing in prompt fields.
- **Settings template cache busting** — the settings HTML is requested with a fresh cache key so an updated extension is less likely to reuse stale markup.
- **Settings selector isolation** — Timeline Memory-specific settings classes reduce collisions with unrelated extension UI selectors.
- **Targeted query-tool descriptions** — the retained tools explicitly tell the main model to use them for one chapter or a narrow chapter range when scene continuity depends on older information.

The lean-core pass also fixed or hardened several retained workflows:

- current-chat timeline data loads explicitly during startup
- disabling the chapter message button removes buttons already rendered in the chat
- obsolete removed-feature settings are stripped from active configuration
- stale Timeline Fill content is removed from existing injection templates
- imported configuration immediately refreshes buttons, tools, profiles, and timeline injection
- **Export All** now preserves every retained preset rather than only the currently selected preset in each category
- stray full-output console logging was removed
- Arc Analyzer now builds its transcript from the stored current chapter boundary instead of depending on whether earlier chapter messages happen to be hidden
- Arc Analyzer explicitly expands its own timeline/history placeholders, preventing macro-engine differences from breaking its request
- malformed but recoverable JSON wrappers, code fences, trailing commas, alternate endpoint field names, and reasoning wrappers are handled safely
- invalid or old-message endpoints are rejected before the popup appears
- oversized analyzer requests are reduced before the API call rather than failing after tokens are spent
- failed chapter summarization no longer marks an Arc Analyzer proposal as completed
- profile overrides persist through **Re-analyze**, and analyzer errors now expose the underlying failure reason

## Removed Features

The following systems and their supporting code were removed rather than merely hidden.

### Timeline Fill

Removed:

- automatic query-plan generation
- automatic chapter interrogation
- Timeline Fill results and injection
- retrieval-progress popup
- Timeline Fill profile, prompts, presets, and limits
- `{{timelineResponses}}`
- `/timeline-fill`
- `/timeline-fill-status`
- `/timeline-fill-abort`

Direct chapter-query tools remain as the focused recall mechanism.

### Auto-Summarize

Removed:

- message-threshold monitoring
- recent-message buffer logic
- automatic endpoint selection
- Auto-Summarize profile and prompts
- automatic chapter creation after assistant messages

Chapter endpoints are created manually or approved through Arc Analyzer.

### Quick Retrieval Controls

Removed:

- Retrieve and Send
- Retrieve and Swipe
- send-bar retrieval buttons
- Extensions-menu retrieval buttons
- Shift+Enter retrieval shortcut
- temporary message-hiding and swipe workflow

These controls depended on Timeline Fill.

### Loading Screen and Custom Media

Removed:

- fullscreen loading overlay
- animated particles
- rotating trivia
- ambient music
- custom background/music pairing
- loading-screen abort interface
- loading-screen asset folders and documentation

Normal SillyTavern progress feedback remains.

### Mini-Games

Removed in full:

- Snake
- Breakout
- Tetris
- game sidebar
- game music switching
- game-specific animation, keyboard, and touch handlers

### Lore Management

Removed:

- autonomous lorebook-management UI
- Lore Management profile and prompt
- session runner and recovery state
- lorebook list/create/update/delete helpers
- temporary hidden-chat workflow
- disabled lore-management function tools
- `/lore-manage`

The function-tool registration required by this system was disabled in the source used for the custom build, despite the original interface and documentation advertising the workflow.

### Agentic Timeline Fill

Removed:

- agentic retrieval profile and prompt
- hidden temporary retrieval conversation
- repeated tool-generation loop
- session recovery and abort state
- profile restoration machinery
- disabled agentic chapter/lore tools
- unrelated dice-tool remnants

The retained chapter-query tools provide direct historical recall without an additional agent session.

### General Chat-Cleanup Utilities

Removed:

- `/remove-reasoning`
- `/removereasoning`
- `/remreason`
- `/remove-tool-calls`
- `/rtc`
- `/removetoolcalls`

These commands modified general SillyTavern chat history and were unrelated to chapter memory.

### Retrieval Slash Commands

Removed:

- `/timeline-query`
- `/timeline-query-chapters`

The underlying recall behavior remains available through `query_timeline_chapter` and `query_timeline_chapters`, avoiding two separate public interfaces for the same query engine.

### Dead, Disabled, and Legacy Code

Removed or cleaned up:

- disabled Lore Management and Agentic tool registrations
- deprecated scene-end terminology and `/scene-end`
- unused message-button modes
- obsolete memory and lore helper functions
- settings handlers with no corresponding UI
- macros and injection fragments belonging to removed systems
- profile and preset fields for deleted workflows
- backup and recovery machinery used only by deleted systems
- loading/game assets
- packaged Git history
- dead debug and full-output logging paths

The remaining interface, tutorial, commands, and documentation describe implemented functions only.

# Data Storage and Safety

Timeline Memory stores chapter records in the active chat's metadata and endpoint flags on chat messages.

Important behavior:

- hidden chapter messages remain in the saved chat
- direct chapter queries can read hidden chapter messages
- removing a chapter can restore its messages to normal visibility
- deleting or rearranging old chat messages can invalidate stored ranges
- re-summarization fails safely when a chapter points beyond available history

Removing the extension does not itself erase the metadata, but the timeline will not be used until a compatible build is installed again.

# Known Limitations

- Summary quality depends on the selected model and prompts.
- The main model may fail to call a chapter-query tool even when older context would help.
- Chapter queries can be expensive because they send the original messages from the requested range.
- `{{chapter}}` and `{{chapterHistory}}` can cause severe prompt bloat when used casually.
- Arc Analyzer suggestions are model-generated and should be reviewed before approval.
- Hidden summarized messages use SillyTavern's system-message state rather than an external archive.
- Deleting or reordering messages after chapter creation can break stored message-range references.
- Connection Profile and provider behavior may vary between SillyTavern releases.

# Troubleshooting

## Arc Analyzer fails or returns no proposals

- Confirm an **Arc Analyzer Profile** is selected and still exists in Connection Manager.
- Check the error toast: API and parsing failures now include the underlying reason rather than only “Arc analysis failed.”
- The analyzer requires at least two visible messages after the latest chapter endpoint.
- Very large current chapters are automatically limited to a recent analysis window; a warning identifies when this happens.
- The model must return endpoint IDs found in the supplied current-chapter transcript. Responses using old timeline IDs are rejected.

## The End Chapter button does not appear

- Confirm **End Chapter** is enabled.
- Reload the active chat after changing the setting.
- Confirm SillyTavern is version 1.13.0 or newer.
- Inspect the browser console for extension-load errors.

## Chapter-query tools do not appear

- Enable **Tool/Function Calls for Chapter Queries**.
- Use a main model/API configuration that supports SillyTavern function tools.
- Reload Extension Settings or the active chat.

## A chapter summary is incorrect

- Edit it directly in the Summaries section, or
- use **Resummarize** with a different profile or prompt.

Manual changes are written to the active chat's timeline after pressing Save.

## Old summarized messages are not visible

They may be marked as system messages by **Hide Summarized Messages**. They remain in the saved chat and are still available to Timeline Memory. Removing the corresponding chapter restores the range when hiding is enabled.

## The settings panel looks outdated after an update

Reload SillyTavern once. This build adds a cache-busting value when loading its settings template, but the browser may still need a full page refresh after replacing extension files.

# Credits and License

Original Timeline Memory author: **Karelian**  
Original project: <https://github.com/unkarelian/timeline-memory>

This package is a custom streamlined build based on that project. See [LICENSE](LICENSE) for the applicable license terms.
