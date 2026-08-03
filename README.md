# Timeline Memory — Lean Edition

Timeline Memory is a SillyTavern extension that divides long chats into summarized chapters and preserves the exact message range behind each summary. The compact timeline can be injected into future generations, while the main model can query the original chapter messages when it needs a specific historical detail.

This is a **custom lean build** of Timeline Memory. The build deliberately removes unrelated utilities, abandoned systems, automatic retrieval workflows, loading-screen entertainment, and legacy code so that the visible interface matches the features that actually remain.

The core workflow is:

> Create a chapter endpoint → generate and review its summary → inject the chapter timeline → query the original chapter only when exact details are needed.

## Requirements

- SillyTavern 1.13 or newer
- SillyTavern's Connection Manager
- At least one saved Connection Profile for chapter summarization
- A tool-capable main RP model when using direct chapter-query tools

Arc Analyzer and chapter queries may use separate Connection Profiles from summarization.

## Installation

1. Open SillyTavern's **Extensions** panel.
2. Install the extension from a ZIP/repository, or place the `timeline-memory` folder in:

   ```text
   public/scripts/extensions/third-party/
   ```

3. Reload SillyTavern.
4. Open **Timeline Memory** in Extension Settings.
5. Select the desired Summarization, Chapter Query, and Arc Analyzer profiles.
6. Enable **End Chapter** under Message Buttons.
7. Enable **Timeline Injection** or place the extension macros manually in your own prompt stack.

## Updating From the Original Build

This lean build retains the same extension ID and chapter-storage format as the original extension.

Existing chat data is preserved:

- chapter summaries remain in `chatMetadata.timeline`
- chapter endpoint markers remain in `message.extra.rmr_chapter`
- manually edited summaries and message ranges remain intact
- messages hidden by chapter summarization remain stored in the chat

Installing this build does **not** run a chat-data deletion or chapter-reset migration.

Settings and metadata belonging only to removed features may remain as harmless orphaned data, but this build no longer reads, displays, injects, or updates them. For example, old Timeline Fill results are ignored and `{{timelineResponses}}` is no longer supported.

Use SillyTavern's normal chat export/backup tools before replacing any extension build.

# How Timeline Memory Works

## 1. Chapter Records — Core

Each stored chapter contains:

- a summary
- the first covered message ID
- the final covered message ID

Chapters are stored per chat. Switching chats loads that chat's own timeline and summary library.

The chapter endpoint itself is also marked on the ending message. This lets the extension determine where the next chapter begins and visually distinguish existing endpoints from ordinary messages.

## 2. Manual Chapter Creation — Core

Enable **End Chapter** to add a stop button to chat messages.

Pressing the stop button on a message:

1. finds the previous chapter endpoint, or the beginning of the chat
2. collects the messages in the new chapter range
3. applies relevant SillyTavern regex processing
4. sends the chapter content to the selected Summarization Profile
5. stores the resulting summary and message range
6. marks the selected message as the chapter endpoint
7. refreshes the timeline injection and summary library

A saved endpoint appears as a checked chapter marker. Pressing that marker removes the chapter record, clears the endpoint marker, and unhides the chapter's messages when **Hide Summarized Messages** is enabled.

## 3. Chapter Summarization — Core

Chapter summaries use independently editable system and user prompts.

The summarization request may include earlier chapter summaries as continuity reference, but the model is instructed to summarize only the selected chapter range.

The included default prompt produces a compact plaintext story-map summary focused on:

- major plot developments
- important character decisions and turning points
- meaningful changes in goals or motivations
- conflicts introduced or resolved
- major shifts in setting, direction, or tone

Summary quality still depends on the selected model and prompt.

### Long-Chapter Chunking

When a chapter does not fit within the selected profile's available context, Timeline Memory:

1. splits the chapter into smaller chunks
2. summarizes each chunk
3. combines those intermediate summaries
4. generates one final chapter summary

If a chunk request fails, the extension offers Retry or Cancel instead of silently storing an incomplete chapter.

**Add chunk summaries as a comment when chunking is required** inserts the intermediate summaries into the chat as a collapsible comment.

**Max Requests per Minute** throttles multi-call summary jobs. Set it to `0` to disable rate limiting.

## 4. Hide Summarized Messages — Core Option

**Hide Summarized Messages** is enabled by default.

After a chapter is successfully summarized, its covered messages are marked as system messages so they no longer occupy the ordinary visible RP context. They are not deleted.

Timeline Memory still reads these messages when:

- re-summarizing the chapter
- answering a direct chapter query
- expanding the full chapter-content macro

Removing the chapter unhides its covered messages when the setting is enabled.

Disable this option when you want completed chapter messages to remain visible and continue entering the normal prompt through SillyTavern's usual chat handling.

## 5. Summary Library — Core

The **Summaries** section displays all stored chapters for the current chat.

Each entry shows its chapter number and message range. From the library you can:

- edit a summary inline
- save manual corrections
- open a larger fullscreen editor
- re-summarize the chapter
- remove the latest chapter

Re-summarizing a chapter does not move its endpoint. It uses the original messages for that chapter and only earlier chapter summaries as reference, preventing later events from contaminating an older summary.

Manual summary correction is strongly recommended whenever a model gets a name, relationship, event, or chronology wrong. The stored summary is the compact continuity record later shown to the RP model.

## 6. Arc Analyzer — Chapter-Creation Assistant

Arc Analyzer reads the current visible chat and proposes natural chapter endpoints based on narrative structure.

It looks for boundaries such as:

- completed story beats
- decisions or turning points
- resolved conflicts
- scene changes
- clear transitions into a new narrative phase

Each proposal contains:

- a short title
- a brief arc summary
- the exact ending message ID
- a justification for the boundary

Arc Analyzer does not silently create chapters. You choose which proposed endpoint to approve, after which the normal chapter-summarization process runs.

Analysis results are cached for the current chat and browser session. Reopening the analyzer can reuse the existing suggestions; **Re-analyze** performs a fresh model call.

Arc Analyzer has its own:

- Connection Profile
- system prompt
- user prompt
- preset library

## 7. Direct Chapter Queries — Core Recall

When **Enable Tool/Function Calls for Chapter Queries** is active, Timeline Memory registers two model tools:

### `query_timeline_chapter`

Queries one chapter by number.

The query request includes:

- that chapter's stored summary
- that chapter's complete original message history
- the model's question

### `query_timeline_chapters`

Queries one contiguous range of chapters.

**Max Chapters per Query** limits the number of chapters allowed in a single range request. The default is `3`; set it to `0` for no limit.

Direct queries include messages hidden by Timeline Memory. They are intended for exact historical recall that would be wasteful to inject every turn, such as:

- what one character knew at a specific time
- the exact circumstances of an earlier conflict
- unresolved promises, clues, or plans
- chronology across a narrow chapter range

The tools are not stealth tools. Their activity may be visible in the chat/tool-call interface depending on the active SillyTavern setup.

This build does not run a separate retrieval planner. The main RP model decides when a chapter query is useful.

## 8. Timeline Injection — Core Prompt Delivery

**Enable Timeline Injection** places a configurable Timeline Memory packet into the main generation context.

Available controls:

- Injection Depth
- Injection Role: System, User, or Assistant
- Injection Prompt Template

The default injection can include the stored chapter timeline and the current message boundaries.

Timeline injection is suppressed during Timeline Memory's own:

- chapter summarization requests
- chapter-query requests
- Arc Analyzer requests

This prevents the extension from recursively feeding its own injected packet into its internal model calls.

## 9. Macros

Timeline Memory registers the following macros:

| Macro | Output |
|---|---|
| `{{timeline}}` | Structured JSON containing chapter summaries and message ranges |
| `{{chapter}}` | Full original contents of every stored chapter |
| `{{chapterSummary}}` | All chapter summaries with chapter headings |
| `{{chapterHistory}}` | Currently visible chat history as structured JSON |
| `{{lastMessageId}}` | Current final message index |
| `{{firstIncludedMessageId}}` | First message after the latest chapter endpoint |

`{{chapter}}` and `{{chapterHistory}}` can become extremely large in long chats. They are primarily intended for specialized prompts such as chapter queries and Arc Analyzer, not routine injection.

The original `{{timelineResponses}}` macro was removed with Timeline Fill.

## 10. Connection Profiles

The lean build uses three profile assignments:

| Profile | Purpose |
|---|---|
| **Summarization Profile** | Creates and re-creates chapter summaries |
| **Chapter Query Profile** | Answers questions using original chapter messages |
| **Arc Analyzer Profile** | Suggests natural chapter endpoints |

A single profile may be used for all three tasks, but separate profiles allow different models or costs for each workflow.

Provider-specific settings supplied by SillyTavern's Connection Manager are passed through where supported, including output-token and reasoning configuration.

## 11. Prompts and Presets

The following workflows retain independent editable prompts and preset libraries:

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

Individual preset exports omit the selected Connection Profile so the prompt preset remains portable.

**Export All** backs up the supported extension settings and all retained presets in all three categories. **Import All** restores them after confirmation and refreshes the relevant buttons, tools, and injection state.

## 12. Tutorial, Mobile Support, and Localization

The built-in tutorial covers only the features that remain in this lean build:

- Connection Profiles
- manual chapter creation
- Arc Analyzer
- summary review and repair
- direct chapter queries
- timeline injection
- macros
- presets and configuration backups
- command reference

The tutorial has separate desktop and mobile behavior. On narrow touch screens it uses a compact floating layout with touch-friendly navigation and viewport-aware scrolling.

English is the fallback language. A Spanish localization file is included for the active interface and tutorial.

## 13. Supported Data Migration

`/timeline-migrate` supports two older timeline formats:

- plaintext chapter lists in the expected `Chapter N (Messages X-Y)` format
- structured chapter entries containing obsolete timestamps

It converts supported plaintext records into the current structured timeline and removes obsolete timestamp fields.

This lean build does not retain deprecated scene terminology or abandoned feature migrations.

# Settings Reference

## General Settings

| Setting | Function |
|---|---|
| **Start Tutorial** | Opens the interactive tutorial |
| **Enable Tool/Function Calls for Chapter Queries** | Registers or unregisters the two direct chapter-query tools |
| **Export All / Import All** | Backs up or restores supported settings and retained presets |

## Arc Analyzer

| Setting | Function |
|---|---|
| **Arc Analyzer Profile** | Selects the Connection Profile used for analysis |
| **Analyze Arcs** | Runs or resumes the analyzer popup |
| **Arc Analyzer Preset** | Applies a saved analyzer prompt configuration |
| **Arc Analyzer System/User Prompt** | Controls how candidate endpoints are selected and formatted |

## Message Buttons

| Setting | Function |
|---|---|
| **End Chapter** | Shows or removes the chapter-end button on chat messages |

## API Connection Profiles

| Setting | Function |
|---|---|
| **Summarization Profile** | Profile used for new summaries and re-summaries |
| **Chapter Query Profile** | Profile used to answer direct chapter queries |
| **Max Requests per Minute** | Throttles multi-call summarization; `0` disables the limit |
| **Max Chapters per Query** | Limits range queries; `0` removes the limit |

## Chapter Settings

| Setting | Function |
|---|---|
| **Hide Summarized Messages** | Reclassifies successfully summarized chapter messages as system messages |
| **Add chunk summaries as a comment** | Inserts intermediate chunk summaries into the chat when chunking occurs |

## Inject at Depth

| Setting | Function |
|---|---|
| **Enable Timeline Injection** | Enables automatic prompt injection |
| **Injection Depth** | Controls placement relative to recent chat messages |
| **Injection Role** | Selects System, User, or Assistant role |
| **Injection Prompt Template** | Controls the exact injected content and macro usage |

# Slash Commands

## Chapter Management

| Command | Function |
|---|---|
| `/chapter-end [message ID]` | Creates a chapter ending at the selected message |
| `/timeline-undo [message ID]` | Removes the endpoint and chapter associated with that message |
| `/timeline-remove chapter=N` | Removes a stored chapter by one-based chapter number |
| `/timeline-migrate` | Converts supported old timeline formats |

`/timeline-remove` aliases:

- `/chapter-remove`
- `/remove-chapter`

`/chapter-end` supports:

- `profile=NAME` — temporary Summarization Profile override
- `quiet=true` — suppresses progress/completion toasts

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
| `/arc-analyze` | Opens Arc Analyzer and generates or resumes endpoint suggestions |

`/arc-analyze` supports `profile=NAME` as a temporary profile override.

# Removed From the Original Build

The following features and supporting code were deliberately removed. They are not merely hidden from the interface.

## Timeline Fill

Removed in full:

- automatic query-plan generation
- automatic chapter interrogation
- `timelineFillResults` processing and injection
- retrieval-progress popup
- Timeline Fill Connection Profile
- Timeline Fill prompts and presets
- Timeline Fill query limits
- `{{timelineResponses}}`
- `/timeline-fill`
- `/timeline-fill-status`
- `/timeline-fill-abort`

Timeline Memory now relies on the two direct chapter-query model tools rather than spending an additional planner call to decide what to retrieve.

## Auto-Summarize

Removed:

- message-threshold monitoring
- recent-message buffer logic
- automatic endpoint selection
- Auto-Summarize profile and prompts
- automatic chapter creation after assistant messages

All chapter endpoints are now created manually or approved through Arc Analyzer.

## Quick Retrieval Controls

Removed:

- Retrieve and Send
- Retrieve and Swipe
- Send-bar retrieval buttons
- Extensions-menu retrieval buttons
- Shift+Enter retrieval shortcut
- temporary message-hiding/swipe workflow

These controls depended on Timeline Fill and are no longer present.

## Loading Screen and Custom Media

Removed:

- fullscreen loading overlay
- animated particles
- rotating trivia
- ambient music
- custom background/music pairing
- loading-screen abort interface
- related assets documentation and media folders

Normal SillyTavern progress feedback remains.

## Mini-Games

Removed in full:

- Snake
- Breakout
- Tetris
- game sidebar
- game music switching
- game-specific animation and input handlers

The mini-games had no role in chapter memory or recall.

## Lore Management

Removed:

- autonomous lorebook-editing UI
- Lore Management profile and prompt
- session runner and recovery state
- lorebook list/create/update/delete helpers
- temporary hidden-chat workflow
- disabled lore-management model tools
- `/lore-manage`

The original build visibly documented this system even though its required model-tool registration was disabled.

## Agentic Timeline Fill

Removed:

- agentic retrieval profile and prompt
- hidden temporary retrieval conversation
- repeated tool-generation loop
- session recovery and abort state
- profile restoration machinery
- disabled agentic chapter/lore tools
- dormant dice-tool remnants

The retained direct chapter-query tools provide the useful recall function without the abandoned agentic session layer.

## General Chat-Cleanup Utilities

Removed:

- `/remove-reasoning`
- `/removereasoning`
- `/remreason`
- `/remove-tool-calls`
- `/rtc`
- `/removetoolcalls`

These commands modified general SillyTavern chat history and were unrelated to timeline memory.

## Retrieval Slash Commands

Removed:

- `/timeline-query`
- `/timeline-query-chapters`

Exact historical recall remains available through:

- `query_timeline_chapter`
- `query_timeline_chapters`

This avoids maintaining two separate interfaces for the same chapter-query engine.

## Dead, Disabled, and Legacy Remnants

Removed or cleaned up:

- disabled Lore Management and Agentic tool registrations
- old scene-end terminology and `/scene-end`
- unused message-button modes
- obsolete memory/lore helper functions
- stale settings handlers with no matching UI
- removed-feature macros and injection fragments
- old profile and preset fields for deleted workflows
- unnecessary backup/session machinery used only by deleted systems
- unused loading/game assets
- packaged Git history
- stray full-output debug logging

The remaining UI, tutorial, commands, and README now describe only implemented functions.

# Data Storage and Safety

Timeline Memory stores its chapter timeline in the active chat's metadata and endpoint flags on chat messages.

Removing the extension does not itself delete the chat's metadata, but the data will not be used until a compatible build is installed again.

Important behaviors:

- hidden chapter messages remain in the saved chat
- chapter queries read hidden chapter messages
- removing a chapter can unhide its messages
- deleting or rearranging old chat messages can invalidate stored message ranges
- re-summarization fails safely when a chapter points beyond the available chat history

Before deleting, reordering, or heavily editing old messages, create a SillyTavern chat export.

# Known Limitations

- Summary quality depends on the selected model and prompts.
- The main model may fail to call a chapter-query tool even when historical recall would help.
- A chapter query can still be expensive because it sends the original messages from the requested chapter range.
- `{{chapter}}` and `{{chapterHistory}}` can create severe prompt bloat when used casually.
- Arc Analyzer suggestions are model-generated and should be reviewed before approval.
- Hiding summarized messages uses SillyTavern's system-message state rather than deleting or externally archiving them.
- Deleting or reordering messages after creating chapters can break stored message-range references.
- Provider and Connection Profile behavior may vary between SillyTavern releases.

# Troubleshooting

## The End Chapter button does not appear

- confirm **End Chapter** is enabled
- reload the chat after changing the setting
- confirm SillyTavern is version 1.13 or newer
- inspect the browser console for extension-load errors

## Chapter-query tools do not appear

- enable **Tool/Function Calls for Chapter Queries**
- use a main model/API setup that supports SillyTavern function tools
- reload Extension Settings or the active chat

## A chapter summary is wrong

- edit it directly in the Summaries section, or
- use **Resummarize** with a different profile/prompt

Manual edits are saved immediately to the current chat's timeline after pressing Save.

## Old summarized messages are missing from view

They may be marked as system messages by **Hide Summarized Messages**. They remain in the saved chat and are still available to Timeline Memory queries. Removing the corresponding chapter unhides its range when the setting is enabled.

# Credits and License

Original Timeline Memory author: **Karelian**  
Original project: `https://github.com/unkarelian/timeline-memory`

This package is a custom reduced build based on that extension. See [LICENSE](LICENSE) for the applicable license terms.
