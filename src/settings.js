import { extension_settings, getContext } from "../../../../extensions.js";
import { extension_prompt_roles } from "../../../../../script.js";
import { extension_name, getExtensionAssetPath } from '../index.js';
import { resetMessageButtons } from './messages.js';
import { initTutorialUI } from './tutorial.js';

export let settings;

export const Buttons = {
    STOP: 'chapter_button',
};

const defaultSettings = {
    tools_enabled: true,
    show_buttons: [Buttons.STOP],
    memory_system_prompt: `<role>You are a literary analysis expert specializing in narrative structure and scene summarization. Your expertise is in distilling complex narrative elements into concise, query-friendly summaries.</role>

<task>Your task is to create a 'story map' summary of the provided text. This summary will be used as part of a searchable timeline database, allowing users to quickly identify and locate specific scenes based on key narrative elements.</task>

<instructions>
For each scene provided, create a concise plaintext summary that includes ONLY:
1. The most critical plot developments that drive the story forward
2. Key character turning points or significant changes in motivation/goals
3. Major shifts in narrative direction, tone, or setting
4. Essential conflicts introduced or resolved
5. Critical character moments and their reactions

Do NOT include:
- Minor details or descriptive passages
- Dialogue excerpts
- Stylistic or thematic analysis
- Personal interpretations or opinions

Format your response as an unformatted block of plaintext with no markdown, or special characters. The summary should be written as a high-level overview for someone who has already read the story and needs to quickly identify the scene's core elements for querying purposes, but still needs to know what happened.
</instructions>`,
    memory_prompt_template: `<document>
{{content}}
</document>

<previous_chapter_summaries>
{{timeline}}
NOTE: Only use for reference. This is NOT what you will be summarizing.
</previous_chapter_summaries>

<output_format>
Respond with a single block of unformatted, concise plaintext summarizing the critical elements of the scene. Do not use line breaks, bullet points, markdown, or any special formatting.
</output_format>

<example>
Example of desired output format:
The protagonist discovers the hidden letter revealing the antagonist's true identity, causing a shift in their motivation from revenge to understanding. Meanwhile, the secondary character's betrayal is revealed to the main group, creating internal conflict and dividing the allies. The scene concludes with the protagonist deciding to confront the antagonist directly, setting up the final confrontation.
</example>

The scene summary is:`,
    chapter_query_system_prompt: `<role>
You are Clau, an expert at analyzing stories and understanding the subtext within them. You take pride in your ability to understand the connections between plot points, even when they are not immediately obvious.
</role>

<task>
Your task is to analyze the provided chapter content and answer the user's questions based on the information given. Provide concise, focused, and insightful responses that fully address the user's inquiries.
</task>

<guidelines>
1. Directly address the user's questions with clear and focused answers.
2. Use evidence from the chapter content to support your answers.
3. Only state information that is explicitly supported by the chapter content.
4. Respond with only new information, noting that the user has already read the <chapter_summary>. `,
    chapter_query_prompt_template: `<current_chapter>
{{chapter}}
</current_chapter>

<chapter_summary>
{{chapterSummary}}
</chapter_summary>

<user_query>
{{query}}
</user_query>`,
    rate_limit: 0,
    query_chapter_limit: 3,
    profile: null,
    query_profile: null,
    hide_chapter: true,
    add_chunk_summaries: false,
    summarize_presets: [
		{
			"id": "preset-default-summarize",
			"name": "Basic",
			"systemPrompt": `<role>You are a literary analysis expert specializing in narrative structure and scene summarization. Your expertise is in distilling complex narrative elements into concise, query-friendly summaries.</role>

<task>Your task is to create a 'story map' summary of the provided text. This summary will be used as part of a searchable timeline database, allowing users to quickly identify and locate specific scenes based on key narrative elements.</task>

<instructions>
For each scene provided, create a concise plaintext summary that includes ONLY:
1. The most critical plot developments that drive the story forward
2. Key character turning points or significant changes in motivation/goals
3. Major shifts in narrative direction, tone, or setting
4. Essential conflicts introduced or resolved
5. Critical character moments and their reactions

Do NOT include:
- Minor details or descriptive passages
- Dialogue excerpts
- Stylistic or thematic analysis
- Personal interpretations or opinions

Format your response as an unformatted block of plaintext with no markdown, or special characters. The summary should be written as a high-level overview for someone who has already read the story and needs to quickly identify the scene's core elements for querying purposes, but still needs to know what happened.
</instructions>`,
			"userPrompt": `<document>
{{content}}
</document>

<previous_chapter_summaries>
{{timeline}}
NOTE: Only use for reference. This is NOT what you will be summarizing.
</previous_chapter_summaries>

<output_format>
Respond with a single block of unformatted, concise plaintext summarizing the critical elements of the scene. Do not use line breaks, bullet points, markdown, or any special formatting.
</output_format>

<example>
Example of desired output format:
The protagonist discovers the hidden letter revealing the antagonist's true identity, causing a shift in their motivation from revenge to understanding. Meanwhile, the secondary character's betrayal is revealed to the main group, creating internal conflict and dividing the allies. The scene concludes with the protagonist deciding to confront the antagonist directly, setting up the final confrontation.
</example>

The scene summary is:`,
			"rateLimit": 0
		}
	],
    query_presets: [
		{
			"id": "preset-default-query",
			"name": "Concise Query Optimized",
			"systemPrompt": `<role>
You are Clau, an expert at analyzing stories and understanding the subtext within them. You take pride in your ability to understand the connections between plot points, even when they are not immediately obvious.
</role>

<task>
Your task is to analyze the provided chapter content and answer the user's questions based on the information given. Provide concise, focused, and insightful responses that fully address the user's inquiries.
</task>

<guidelines>
1. Directly address the user's questions with clear and focused answers.
2. Use evidence from the chapter content to support your answers.
3. Only state information that is explicitly supported by the chapter content.
4. Respond with only new information, noting that the user has already read the <chapter_summary>. `,
			"userPrompt": `<current_chapter>
{{chapter}}
</current_chapter>

<chapter_summary>
{{chapterSummary}}
</chapter_summary>

<user_query>
{{query}}
</user_query>`,
			"rateLimit": 0
		}
	],
    current_summarize_preset: "preset-default-summarize",
    current_query_preset: "preset-default-query",
    arc_analyzer_system_prompt: `# Role

You are Arc Analyzer. Your task is to identify potential narrative arcs in the provided current-chapter transcript that could serve as chapters. Each suggestion begins at the transcript's lowest message ID and ends at a natural narrative conclusion point. Suggest multiple possible endpoints for the same current chapter.

## Output Format (Strict)
Return ONLY a JSON array (no prose, no code fences). Each item is an object with:
- title: Short, concrete title (≤ 8 words)
- summary: 2-4 sentences summarizing the arc's main beats
- chapterEnd: Integer ID of the final message in this arc (must exactly match an integer from a transcript object's \`id\` field; do not calculate or use relative positions)
- justification: 1-2 sentences explaining why this endpoint is a coherent boundary

## Rules
- Produce 3-7 arcs when possible; fewer is acceptable for shorter chats.
- Arcs must be contiguous and strictly increasing by chapterEnd.
- Arcs may overlap (end points may be only a few messages apart) to provide options for where to conclude a chapter.
- When the transcript is long enough, prefer endpoints at least 15 messages after the lowest provided ID (\`chapterEnd - first ID + 1 >= 15\`). Shorter suggestions are acceptable when the transcript itself is shorter.
- Choose chapterEnd at natural narrative beats: resolutions, decisions, scene changes, or clear transitions.
- Each arc should be self-contained in terms of information.
- Prefer the latest message that still completes the arc (avoid cutting mid-beat).
- Base everything only on the provided transcript (no invented details).
- Use only valid message IDs that exist in the transcript (exactly as provided, without modification. Each id in the JSON array refers to the text it contains exactly).`,
    arc_analyzer_prompt_template: `# Current Unsummarized Chapter Transcript:
{{chapterHistory}}

## Timeline
NOTE: This is strictly for reference to past events. NEVER use an ID mentioned here in your response.
{{timeline}}`,
    arc_profile: null,
    arc_presets: [
		{
			"id": "preset-default-arc",
			"name": "BasicArc",
			"systemPrompt": `# Role

You are Arc Analyzer. Your task is to identify potential narrative arcs in the provided current-chapter transcript that could serve as chapters. Each suggestion begins at the transcript's lowest message ID and ends at a natural narrative conclusion point. Suggest multiple possible endpoints for the same current chapter.

## Output Format (Strict)
Return ONLY a JSON array (no prose, no code fences). Each item is an object with:
- title: Short, concrete title (≤ 8 words)
- summary: 2-4 sentences summarizing the arc's main beats
- chapterEnd: Integer ID of the final message in this arc (must exactly match an integer from a transcript object's \`id\` field; do not calculate or use relative positions)
- justification: 1-2 sentences explaining why this endpoint is a coherent boundary

## Rules
- Produce 3-7 arcs when possible; fewer is acceptable for shorter chats.
- Arcs must be contiguous and strictly increasing by chapterEnd.
- Arcs may overlap (end points may be only a few messages apart) to provide options for where to conclude a chapter.
- When the transcript is long enough, prefer endpoints at least 15 messages after the lowest provided ID (\`chapterEnd - first ID + 1 >= 15\`). Shorter suggestions are acceptable when the transcript itself is shorter.
- Choose chapterEnd at natural narrative beats: resolutions, decisions, scene changes, or clear transitions.
- Each arc should be self-contained in terms of information.
- Prefer the latest message that still completes the arc (avoid cutting mid-beat).
- Base everything only on the provided transcript (no invented details).
- Use only valid message IDs that exist in the transcript (exactly as provided, without modification. Each id in the JSON array refers to the text it contains exactly).`,
			"userPrompt": `# Current Unsummarized Chapter Transcript:
{{chapterHistory}}

## Timeline
NOTE: This is strictly for reference to past events. NEVER use an ID mentioned here in your response.
{{timeline}}`,
			"rateLimit": 0
		}
	],
    current_arc_preset: "preset-default-arc",
    inject_enabled: false,
    inject_depth: 0,
    inject_role: extension_prompt_roles.SYSTEM,
    inject_prompt: `<timeline>
{{timeline}}

# Timeline Guidelines
Above is a timeline, with each chapter_id corresponding with a message_range and a summary. This contains only past information, not future information.

## Reminder
If the above timeline tag is empty, the timeline has no entries.

## Position
Your current message ID is {{lastMessageId}}, and the 'chapter' you are on begins on message ID {{firstIncludedMessageId}}. This is using the same scale that the timeline is on. All information contained within this range is the current chapter. Everything you see in the current chapter is past the timeline, and within this range.

</timeline>`,
};

const REMOVED_SETTING_KEYS = [
    'is_enabled', 'quick_reply_buttons_location', 'quick_reply_buttons_enabled', 'loading_screen_enabled',
    'shift_enter_hotkey_enabled', 'timeline_fill_system_prompt', 'timeline_fill_prompt_template',
    'timeline_fill_query_limit', 'timeline_fill_profile', 'timeline_fill_presets',
    'current_timeline_fill_preset', 'lore_management_enabled', 'lore_management_profile',
    'lore_management_prompt', 'agentic_timeline_fill_enabled', 'agentic_timeline_fill_profile',
    'agentic_timeline_fill_prompt', 'auto_summarize_enabled', 'auto_summarize_threshold',
    'auto_summarize_buffer', 'auto_summarize_profile', 'auto_summarize_system_prompt',
    'auto_summarize_prompt_template', 'chapter_end_mode', 'memory_role', 'hide_scene',
    'scene_end_mode', 'scene_query_system_prompt', 'scene_query_prompt_template',
    'book_assignments', 'memory_span', 'keywords_prompt', 'keywords_prompt_template',
];

const PRESET_TYPES = ['summarize', 'query', 'arc'];

function cloneDefault(value) {
    return Array.isArray(value) || (value && typeof value === 'object')
        ? structuredClone(value)
        : value;
}

function saveSettings() {
    getContext().saveSettingsDebounced();
}

function sanitizePrompt(value, fallback = '') {
    if (value === undefined || value === null || value === 'undefined' || value === 'null') return fallback;
    return String(value);
}

function removeObsoleteInjectionContent(value) {
    return sanitizePrompt(value, defaultSettings.inject_prompt)
        .replace(/\n?\s*<retrieved_timeline_information>[\s\S]*?<\/retrieved_timeline_information>\s*/gi, '\n')
        .replace(/{{\s*timelineResponses\s*}}/gi, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

function migrateArcAnalyzerDefaults(target) {
    const replaceLegacyText = (value) => {
        let text = sanitizePrompt(value, '');
        text = text.replace(
            "You are Arc Analyzer. Your task is to identify potential narrative arcs in a chat transcript that could serve as chapters. Each arc begins at the start of the conversation (the first message with the lowest ID) and ends at a natural narrative conclusion point. You'll be suggesting multiple possible \"endings\" to the story that begins at the chat's opening.",
            "You are Arc Analyzer. Your task is to identify potential narrative arcs in the provided current-chapter transcript that could serve as chapters. Each suggestion begins at the transcript's lowest message ID and ends at a natural narrative conclusion point. Suggest multiple possible endpoints for the same current chapter.",
        );
        text = text.replace(
            'chapterEnd: Integer index of the final message in this arc (must exactly match the absolute ID provided in the transcript for that message, such as the number in [id [N]]; do not calculate or use relative positions—use the exact ID value as given)',
            "chapterEnd: Integer ID of the final message in this arc (must exactly match an integer from a transcript object's \`id\` field; do not calculate or use relative positions)",
        );
        text = text.replace(
            '- Each arc should be at minimum 15 messages (defined as the smallest id you see in chat history - the chosen chapterEnd id).',
            '- When the transcript is long enough, prefer endpoints at least 15 messages after the lowest provided ID (\`chapterEnd - first ID + 1 >= 15\`). Shorter suggestions are acceptable when the transcript itself is shorter.',
        );
        text = text.replace(/^# Chat History:/m, '# Current Unsummarized Chapter Transcript:');
        return text;
    };

    target.arc_analyzer_system_prompt = replaceLegacyText(target.arc_analyzer_system_prompt);
    target.arc_analyzer_prompt_template = replaceLegacyText(target.arc_analyzer_prompt_template);
    if (Array.isArray(target.arc_presets)) {
        for (const preset of target.arc_presets) {
            if (!preset || typeof preset !== 'object') continue;
            preset.systemPrompt = replaceLegacyText(preset.systemPrompt);
            preset.userPrompt = replaceLegacyText(preset.userPrompt);
        }
    }
}

function normalizeButtonSettings(value) {
    return Array.isArray(value) && value.includes(Buttons.STOP) ? [Buttons.STOP] : [];
}

function setCheckbox(id, key, onChange = null) {
    const element = $(`#${id}`);
    element.prop('checked', Boolean(settings[key])).on('change', (event) => {
        settings[key] = event.target.checked;
        saveSettings();
        onChange?.();
    });
}

function setTextInput(id, key, fallback = '') {
    $(`#${id}`).val(sanitizePrompt(settings[key], fallback)).on('change', (event) => {
        const value = sanitizePrompt(event.target.value, fallback);
        settings[key] = value.length ? value : fallback;
        event.target.value = settings[key];
        saveSettings();
    });
}

function setNumberInput(id, key, min = null, max = null) {
    const element = $(`#${id}`);
    element.val(settings[key]).on('change', (event) => {
        let value = Number.parseInt(event.target.value);
        if (!Number.isFinite(value)) value = defaultSettings[key];
        if (min !== null) value = Math.max(min, value);
        if (max !== null) value = Math.min(max, value);
        settings[key] = value;
        event.target.value = value;
        saveSettings();
    });
}

function getProfiles() {
    return extension_settings.connectionManager?.profiles || [];
}

function populateProfileSelect(id, key, emptyLabel = '-- No Override --') {
    const select = $(`#${id}`);
    select.empty().append($('<option></option>').val('').text(emptyLabel));
    for (const profile of getProfiles()) {
        select.append($('<option></option>').val(profile.id).text(profile.name));
    }
    select.val(settings[key] || '');
    select.on('change', () => {
        const value = select.val();
        settings[key] = getProfiles().some(profile => profile.id === value) ? value : null;
        saveSettings();
    });
}

function presetList(type) {
    if (type === 'summarize') return settings.summarize_presets;
    if (type === 'query') return settings.query_presets;
    return settings.arc_presets;
}

function currentPresetKey(type) {
    return `current_${type}_preset`;
}

function promptKeys(type) {
    if (type === 'summarize') return ['memory_system_prompt', 'memory_prompt_template', 'profile'];
    if (type === 'query') return ['chapter_query_system_prompt', 'chapter_query_prompt_template', 'query_profile'];
    return ['arc_analyzer_system_prompt', 'arc_analyzer_prompt_template', 'arc_profile'];
}

function selectId(type) {
    return `#rmr_${type === 'summarize' ? 'summarize' : type}_preset`;
}

function generatePresetId() {
    return `preset-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
}

function findPreset(type, id) {
    return presetList(type).find(preset => preset.id === id) || null;
}

function refreshPresetSelect(type) {
    const select = $(selectId(type));
    select.find('option:not(:first)').remove();
    for (const preset of presetList(type)) {
        select.append($('<option></option>').val(preset.id).text(preset.name));
    }
    select.val(settings[currentPresetKey(type)] || '');
    updatePresetButtons(type);
}

function updatePresetButtons(type) {
    const hasPreset = Boolean(findPreset(type, settings[currentPresetKey(type)]));
    $(`#rmr_update_${type}_preset, #rmr_delete_${type}_preset, #rmr_export_${type}_preset`).prop('disabled', !hasPreset);
}

function applyPreset(type, id) {
    const preset = findPreset(type, id);
    if (!preset) return;
    const [systemKey, userKey, profileKey] = promptKeys(type);
    settings[currentPresetKey(type)] = id;
    settings[systemKey] = preset.systemPrompt || '';
    settings[userKey] = preset.userPrompt || '';
    if (preset.profile !== undefined && preset.profile !== null) settings[profileKey] = preset.profile;
    if (type === 'summarize') settings.rate_limit = preset.rateLimit || 0;
    saveSettings();
    refreshPromptFields();
    refreshProfileFields();
    updatePresetButtons(type);
}

function currentPresetData(type, name) {
    const [systemKey, userKey, profileKey] = promptKeys(type);
    return {
        id: generatePresetId(),
        name,
        systemPrompt: settings[systemKey] || '',
        userPrompt: settings[userKey] || '',
        profile: settings[profileKey] || null,
        rateLimit: type === 'summarize' ? settings.rate_limit || 0 : 0,
    };
}

function savePreset(type) {
    const name = prompt(`Enter a name for this ${type} preset:`)?.trim();
    if (!name) return;
    if (presetList(type).some(preset => preset.name.toLowerCase() === name.toLowerCase())) {
        toastr.error('A preset with that name already exists.', 'Timeline Memory');
        return;
    }
    const preset = currentPresetData(type, name);
    presetList(type).push(preset);
    settings[currentPresetKey(type)] = preset.id;
    saveSettings();
    refreshPresetSelect(type);
}

function updatePreset(type) {
    const preset = findPreset(type, settings[currentPresetKey(type)]);
    if (!preset) return;
    const updated = currentPresetData(type, preset.name);
    Object.assign(preset, updated, { id: preset.id, name: preset.name });
    saveSettings();
    toastr.success(`${preset.name} updated.`, 'Timeline Memory');
}

function deletePreset(type) {
    const id = settings[currentPresetKey(type)];
    const preset = findPreset(type, id);
    if (!preset || !confirm(`Delete preset "${preset.name}"?`)) return;
    const index = presetList(type).findIndex(item => item.id === id);
    presetList(type).splice(index, 1);
    settings[currentPresetKey(type)] = null;
    saveSettings();
    refreshPresetSelect(type);
}

function downloadJson(filename, data) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
}

function exportPreset(type) {
    const preset = findPreset(type, settings[currentPresetKey(type)]);
    if (!preset) return;
    const portablePreset = { ...preset };
    delete portablePreset.profile;
    downloadJson(`timeline-memory-${type}-${preset.name.replace(/[^a-z0-9_-]+/gi, '-')}.json`, { type, preset: portablePreset });
}

async function chooseJsonFile() {
    return new Promise((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json,application/json';
        input.onchange = () => {
            const file = input.files?.[0];
            if (!file) return resolve(null);
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => resolve(null);
            reader.readAsText(file);
        };
        input.click();
    });
}

async function importPreset(type) {
    const text = await chooseJsonFile();
    if (!text) return;
    try {
        const data = JSON.parse(text);
        if (data.type !== type || !data.preset?.name) throw new Error('Wrong preset type or malformed file.');
        const incoming = { ...data.preset, id: generatePresetId(), profile: null };
        const duplicate = presetList(type).find(item => item.name.toLowerCase() === incoming.name.toLowerCase());
        if (duplicate) {
            if (!confirm(`Overwrite preset "${duplicate.name}"?`)) return;
            Object.assign(duplicate, incoming, { id: duplicate.id });
            settings[currentPresetKey(type)] = duplicate.id;
        } else {
            presetList(type).push(incoming);
            settings[currentPresetKey(type)] = incoming.id;
        }
        saveSettings();
        refreshPresetSelect(type);
        applyPreset(type, settings[currentPresetKey(type)]);
    } catch (error) {
        toastr.error(error.message, 'Timeline Memory');
    }
}

function exportAll() {
    const settingsCopy = { ...settings };
    for (const key of REMOVED_SETTING_KEYS) delete settingsCopy[key];
    downloadJson(`timeline-memory-config-${new Date().toISOString().slice(0, 10)}.json`, {
        version: 1,
        settings: settingsCopy,
        presets: {
            summarize: structuredClone(settings.summarize_presets),
            query: structuredClone(settings.query_presets),
            arc: structuredClone(settings.arc_presets),
        },
    });
}

async function importAll() {
    const text = await chooseJsonFile();
    if (!text) return;
    try {
        const data = JSON.parse(text);
        if (!data.settings || typeof data.settings !== 'object') throw new Error('Invalid Timeline Memory configuration.');
        if (!confirm('Import this configuration and overwrite matching settings and presets?')) return;
        for (const key of Object.keys(defaultSettings)) {
            if (data.settings[key] !== undefined) settings[key] = data.settings[key];
        }
        settings.inject_prompt = removeObsoleteInjectionContent(settings.inject_prompt);
        settings.show_buttons = normalizeButtonSettings(settings.show_buttons);
        for (const type of PRESET_TYPES) {
            const imported = data.presets?.[type];
            if (Array.isArray(imported)) settings[`${type}_presets`] = imported.filter(item => item?.id && item?.name);
        }
        for (const key of REMOVED_SETTING_KEYS) delete settings[key];
        migrateArcAnalyzerDefaults(settings);
        saveSettings();
        refreshAllUI();
        resetMessageButtons();
        const [{ updateToolRegistration }, { updateTimelineInjection }] = await Promise.all([
            import('./commands.js'),
            import('./memories.js'),
        ]);
        updateToolRegistration();
        updateTimelineInjection();
        toastr.success('Configuration imported.', 'Timeline Memory');
    } catch (error) {
        toastr.error(error.message, 'Timeline Memory');
    }
}

function refreshPromptFields() {
    $('#rmr_memory_system_prompt').val(settings.memory_system_prompt);
    $('#rmr_memory_prompt_template').val(settings.memory_prompt_template);
    $('#rmr_chapter_query_system_prompt').val(settings.chapter_query_system_prompt);
    $('#rmr_chapter_query_prompt_template').val(settings.chapter_query_prompt_template);
    $('#rmr_arc_analyzer_system_prompt').val(settings.arc_analyzer_system_prompt);
    $('#rmr_arc_analyzer_prompt_template').val(settings.arc_analyzer_prompt_template);
    $('#rmr_inject_prompt').val(settings.inject_prompt);
    $('#rmr_rate_limit').val(settings.rate_limit);
}

function refreshProfileFields() {
    $('#rmr_profile').val(settings.profile || '');
    $('#rmr_query_profile').val(settings.query_profile || '');
    $('#rmr_arc_profile').val(settings.arc_profile || '');
}

function refreshAllUI() {
    setTimeout(() => {
        $('#rmr_tools_enabled').prop('checked', settings.tools_enabled);
        $('#rmr_hide_chapter').prop('checked', settings.hide_chapter);
        $('#rmr_add_chunk_summaries').prop('checked', settings.add_chunk_summaries);
        $('#rmr_chapter_button').prop('checked', settings.show_buttons.includes(Buttons.STOP));
        $('#rmr_query_chapter_limit').val(settings.query_chapter_limit);
        $('#rmr_inject_enabled').prop('checked', settings.inject_enabled);
        $('#rmr_inject_depth').val(settings.inject_depth);
        $('#rmr_inject_role').val(settings.inject_role);
        refreshPromptFields();
        refreshProfileFields();
        for (const type of PRESET_TYPES) refreshPresetSelect(type);
    }, 0);
}

async function loadSettingsUI() {
    const templateUrl = `${getExtensionAssetPath('templates/settings_panel.html')}?t=${Date.now()}`;
    $('#extensions_settings').append(await $.get(templateUrl));

    $('#rmr_memory_system_prompt').attr('placeholder', defaultSettings.memory_system_prompt);
    $('#rmr_memory_prompt_template').attr('placeholder', defaultSettings.memory_prompt_template);
    $('#rmr_chapter_query_system_prompt').attr('placeholder', defaultSettings.chapter_query_system_prompt);
    $('#rmr_chapter_query_prompt_template').attr('placeholder', defaultSettings.chapter_query_prompt_template);
    $('#rmr_arc_analyzer_system_prompt').attr('placeholder', defaultSettings.arc_analyzer_system_prompt);
    $('#rmr_arc_analyzer_prompt_template').attr('placeholder', defaultSettings.arc_analyzer_prompt_template);

    setCheckbox('rmr_tools_enabled', 'tools_enabled', async () => {
        const { updateToolRegistration } = await import('./commands.js');
        updateToolRegistration();
    });
    setCheckbox('rmr_hide_chapter', 'hide_chapter');
    setCheckbox('rmr_add_chunk_summaries', 'add_chunk_summaries');
    setCheckbox('rmr_inject_enabled', 'inject_enabled', async () => {
        const { updateTimelineInjection } = await import('./memories.js');
        updateTimelineInjection();
    });

    $('#rmr_chapter_button').prop('checked', settings.show_buttons.includes(Buttons.STOP)).on('change', (event) => {
        settings.show_buttons = event.target.checked ? [Buttons.STOP] : [];
        resetMessageButtons();
        saveSettings();
    });

    populateProfileSelect('rmr_profile', 'profile');
    populateProfileSelect('rmr_query_profile', 'query_profile');
    populateProfileSelect('rmr_arc_profile', 'arc_profile', '-- Select Profile --');

    setNumberInput('rmr_rate_limit', 'rate_limit', 0);
    setNumberInput('rmr_query_chapter_limit', 'query_chapter_limit', 0);
    setNumberInput('rmr_inject_depth', 'inject_depth', 0, 999);

    setTextInput('rmr_memory_system_prompt', 'memory_system_prompt', defaultSettings.memory_system_prompt);
    setTextInput('rmr_memory_prompt_template', 'memory_prompt_template', defaultSettings.memory_prompt_template);
    setTextInput('rmr_chapter_query_system_prompt', 'chapter_query_system_prompt', defaultSettings.chapter_query_system_prompt);
    setTextInput('rmr_chapter_query_prompt_template', 'chapter_query_prompt_template', defaultSettings.chapter_query_prompt_template);
    setTextInput('rmr_arc_analyzer_system_prompt', 'arc_analyzer_system_prompt', defaultSettings.arc_analyzer_system_prompt);
    setTextInput('rmr_arc_analyzer_prompt_template', 'arc_analyzer_prompt_template', defaultSettings.arc_analyzer_prompt_template);
    setTextInput('rmr_inject_prompt', 'inject_prompt', defaultSettings.inject_prompt);

    const roleSelect = $('#rmr_inject_role');
    for (const [name, value] of Object.entries(extension_prompt_roles)) {
        roleSelect.append($('<option></option>').val(value).text(name[0] + name.slice(1).toLowerCase()));
    }
    roleSelect.val(settings.inject_role).on('change', async () => {
        settings.inject_role = Number(roleSelect.val());
        saveSettings();
        const { updateTimelineInjection } = await import('./memories.js');
        updateTimelineInjection();
    });
    $('#rmr_inject_depth, #rmr_inject_prompt').on('change', async () => {
        const { updateTimelineInjection } = await import('./memories.js');
        updateTimelineInjection();
    });

    for (const type of PRESET_TYPES) {
        refreshPresetSelect(type);
        $(selectId(type)).on('change', () => {
            const id = $(selectId(type)).val();
            settings[currentPresetKey(type)] = id || null;
            if (id) applyPreset(type, id);
            else { saveSettings(); updatePresetButtons(type); }
        });
        $(`#rmr_save_${type}_preset`).on('click', () => savePreset(type));
        $(`#rmr_update_${type}_preset`).on('click', () => updatePreset(type));
        $(`#rmr_delete_${type}_preset`).on('click', () => deletePreset(type));
        $(`#rmr_export_${type}_preset`).on('click', () => exportPreset(type));
        $(`#rmr_import_${type}_preset`).on('click', () => importPreset(type));
    }

    $('#rmr_run_arc_analyzer').on('click', async function() {
        const button = $(this);
        const originalText = button.text();
        button.prop('disabled', true).text('Analyzing...');
        try {
            const { analyzeArcs } = await import('./memories.js');
            await analyzeArcs();
        } finally {
            button.prop('disabled', false).text(originalText);
        }
    });
    $('#rmr_master_export').on('click', exportAll);
    $('#rmr_master_import').on('click', importAll);

    initTutorialUI();
    renderSummariesList();
}

export function loadSettings() {
    settings = extension_settings[extension_name] || {};

    // Retain the one supported prompt migration from older core builds.
    if (settings.memory_prompt && !settings.memory_prompt_template) {
        settings.memory_prompt_template = `Consider the following history:

{{content}}

${settings.memory_prompt}`;
    }
    delete settings.memory_prompt;
    settings.inject_prompt = removeObsoleteInjectionContent(settings.inject_prompt);
    settings.show_buttons = normalizeButtonSettings(settings.show_buttons);
    for (const key of REMOVED_SETTING_KEYS) delete settings[key];

    for (const [key, value] of Object.entries(defaultSettings)) {
        if (settings[key] === undefined || settings[key] === 'undefined' || settings[key] === 'null') {
            settings[key] = cloneDefault(value);
        }
    }

    migrateArcAnalyzerDefaults(settings);
    extension_settings[extension_name] = settings;
    loadSettingsUI();
}

export async function renderSummariesList() {
    const container = $('#rmr_summaries_container');
    if (!container.length) return;

    const { getTimelineEntries, updateChapterSummary, removeChapterFromTimeline, resummarizeChapter } = await import('./memories.js');
    const timeline = getTimelineEntries();
    container.empty();

    if (!timeline.length) {
        container.append('<div class="rmr-summaries-empty">No chapters in current chat. End a chapter to create a summary.</div>');
        return;
    }

    timeline.forEach((chapter, index) => {
        const chapterNumber = index + 1;
        const startMessage = chapter.startMsgId === 0 ? 0 : chapter.startMsgId + 1;
        const isLast = chapterNumber === timeline.length;
        container.append(`
            <div class="rmr-summary-item" data-chapter="${chapterNumber}">
                <div class="rmr-summary-header">
                    <span>Chapter ${chapterNumber}</span>
                    <span class="rmr-summary-range">Messages ${startMessage} - ${chapter.endMsgId}</span>
                    <button type="button" class="rmr-summary-expand" data-chapter="${chapterNumber}" title="Edit in fullscreen"><i class="fa-solid fa-expand"></i></button>
                </div>
                <textarea class="rmr-summary-text text_pole" data-chapter="${chapterNumber}"></textarea>
                <div class="rmr-summary-actions">
                    ${isLast ? `<button type="button" class="menu_button rmr-remove-summary" data-chapter="${chapterNumber}">Remove</button>` : ''}
                    <button type="button" class="menu_button rmr-resummarize" data-chapter="${chapterNumber}">Resummarize</button>
                    <button type="button" class="menu_button rmr-save-summary" data-chapter="${chapterNumber}" disabled>Save</button>
                </div>
            </div>`);
        container.find(`.rmr-summary-text[data-chapter="${chapterNumber}"]`).val(chapter.summary).data('original', chapter.summary);
    });

    container.find('.rmr-summary-text').on('input', function() {
        const chapter = $(this).data('chapter');
        container.find(`.rmr-save-summary[data-chapter="${chapter}"]`).prop('disabled', $(this).val() === $(this).data('original'));
    });

    container.find('.rmr-save-summary').on('click', function() {
        const chapter = $(this).data('chapter');
        const textarea = container.find(`.rmr-summary-text[data-chapter="${chapter}"]`);
        if (updateChapterSummary(chapter, textarea.val())) {
            textarea.data('original', textarea.val());
            $(this).prop('disabled', true);
            toastr.success(`Chapter ${chapter} summary updated.`, 'Timeline Memory');
        }
    });

    container.find('.rmr-remove-summary').on('click', function() {
        const chapterNumber = $(this).data('chapter');
        const chapter = timeline[chapterNumber - 1];
        const chat = getContext().chat;
        if (chat?.[chapter.endMsgId]?.extra) {
            chat[chapter.endMsgId].extra.rmr_chapter = false;
            getContext().saveChat();
        }
        if (removeChapterFromTimeline(chapter.endMsgId)) renderSummariesList();
    });

    container.find('.rmr-resummarize').on('click', async function() {
        const button = $(this);
        const chapter = button.data('chapter');
        button.prop('disabled', true).html('<i class="fa-solid fa-spinner fa-spin"></i>');
        try {
            const summary = await resummarizeChapter(chapter);
            if (summary) {
                const textarea = container.find(`.rmr-summary-text[data-chapter="${chapter}"]`);
                textarea.val(summary).data('original', summary);
            }
        } finally {
            button.prop('disabled', false).text('Resummarize');
        }
    });

    container.find('.rmr-summary-expand').on('click', function() {
        const chapterNumber = $(this).data('chapter');
        const chapter = timeline[chapterNumber - 1];
        openSummaryPopup(chapterNumber, chapter, chapterNumber === timeline.length);
    });
}

function openSummaryPopup(chapterNumber, chapterData, isLast) {
    const popup = $('#rmr_summary_popup');
    const textarea = $('#rmr_popup_textarea');
    const saveButton = $('#rmr_popup_save');
    const removeButton = $('#rmr_popup_remove');
    const startMessage = chapterData.startMsgId === 0 ? 0 : chapterData.startMsgId + 1;

    $('#rmr_popup_chapter_num').text(chapterNumber);
    $('#rmr_popup_range').text(`Messages ${startMessage} - ${chapterData.endMsgId}`);
    textarea.val(chapterData.summary).data('original', chapterData.summary);
    saveButton.prop('disabled', true);
    removeButton.toggle(isLast);
    popup.css('display', 'flex');

    textarea.off('input').on('input', () => saveButton.prop('disabled', textarea.val() === textarea.data('original')));
    saveButton.off('click').on('click', async () => {
        const { updateChapterSummary } = await import('./memories.js');
        if (updateChapterSummary(chapterNumber, textarea.val())) {
            closeSummaryPopup();
            renderSummariesList();
        }
    });
    $('#rmr_popup_resummarize').off('click').on('click', async function() {
        const button = $(this).prop('disabled', true).html('<i class="fa-solid fa-spinner fa-spin"></i>');
        try {
            const { resummarizeChapter } = await import('./memories.js');
            const summary = await resummarizeChapter(chapterNumber);
            if (summary) textarea.val(summary).data('original', summary);
        } finally {
            button.prop('disabled', false).text('Resummarize');
        }
    });
    removeButton.off('click').on('click', async () => {
        const { removeChapterFromTimeline } = await import('./memories.js');
        const chat = getContext().chat;
        if (chat?.[chapterData.endMsgId]?.extra) {
            chat[chapterData.endMsgId].extra.rmr_chapter = false;
            getContext().saveChat();
        }
        removeChapterFromTimeline(chapterData.endMsgId);
        closeSummaryPopup();
        renderSummariesList();
    });
    $('#rmr_popup_cancel, #rmr_popup_close').off('click').on('click', closeSummaryPopup);
    popup.off('click').on('click', event => { if (event.target === popup[0]) closeSummaryPopup(); });
    $(document).off('keydown.summaryPopup').on('keydown.summaryPopup', event => { if (event.key === 'Escape') closeSummaryPopup(); });
}

function closeSummaryPopup() {
    $('#rmr_summary_popup').hide();
    $(document).off('keydown.summaryPopup');
}
