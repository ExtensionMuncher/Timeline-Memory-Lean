import { extension_settings, getContext } from "../../../../extensions.js";
import { MacrosParser, evaluateMacros } from "../../../../macros.js";
import { getRegexedString, regex_placement } from '../../../regex/engine.js';
import { escapeRegex, trimSpaces } from "../../../../utils.js";
import { settings } from "./settings.js";
import { toggleChapterHighlight } from "./messages.js";
import { debug } from "./logging.js";
import { ConnectionManagerRequestService } from "../../../shared.js";
import { amount_gen, main_api, setExtensionPrompt, extension_prompt_types, extension_prompt_roles } from "../../../../../script.js";
import { oai_settings, openai_settings, chat_completion_sources, reasoning_effort_types } from "../../../../../scripts/openai.js";
import { reasoning_templates } from "../../../../../scripts/reasoning.js";
import { getPresetManager } from "../../../../../scripts/preset-manager.js";
import { translate } from "../../../../../scripts/i18n.js";

const runSlashCommand = getContext().executeSlashCommandsWithOptions;
const CHAT_COMPLETION_APIS = ['claude', 'openrouter', 'windowai', 'scale', 'ai21', 'makersuite', 'vertexai', 'mistralai', 'custom', 'google', 'cohere', 'perplexity', 'groq', '01ai', 'nanogpt', 'deepseek', 'aimlapi', 'xai', 'pollinations', 'moonshot', 'zai'];

/**
 * Get the reasoning effort value based on the profile's chat completion source.
 * This replicates the logic from SillyTavern's openai.js getReasoningEffort function.
 * @param {string} profileId - The connection profile ID
 * @returns {string|undefined} The reasoning effort value to use
 */
function getReasoningEffort(profileId) {
	// Get profile settings
	try {
		const profiles = extension_settings?.connectionManager?.profiles || [];
		const profile = profiles.find(p => p.id === profileId);

		if (!profile) {
			debug('Profile not found for reasoning effort:', profileId);
			// Fallback to current settings
			return oai_settings.reasoning_effort;
		}

		// Get preset settings to find reasoning_effort
		let reasoningEffort = null;
		if (profile.preset) {
			// Claude and other chat completion sources use the 'openai' preset manager
			let presetManagerApi = profile.api;

			if (CHAT_COMPLETION_APIS.includes(profile.api) || profile.api === 'openai') {
				presetManagerApi = 'openai';
			}

			const presetManager = getPresetManager(presetManagerApi);
			if (presetManager) {
				// Get preset settings
				if (presetManagerApi === 'openai') {
					const openaiPresets = presetManager.getAllPresets();
					const presetIndex = openaiPresets.indexOf(profile.preset);

					if (presetIndex >= 0 && openai_settings[presetIndex]) {
						reasoningEffort = openai_settings[presetIndex].reasoning_effort;
						debug('Found reasoning effort from preset:', reasoningEffort);
					}
				}
			}
		}

		// If no reasoning effort in preset, use current settings
		if (!reasoningEffort) {
			reasoningEffort = oai_settings.reasoning_effort;
			debug('Using default reasoning effort:', reasoningEffort);
		}

		// Map the API type to chat completion source for proper value conversion
		const apiToSource = {
			'openai': chat_completion_sources.OPENAI,
			'claude': chat_completion_sources.CLAUDE,
			'openrouter': chat_completion_sources.OPENROUTER,
			'ai21': chat_completion_sources.AI21,
			'makersuite': chat_completion_sources.MAKERSUITE,
			'vertexai': chat_completion_sources.VERTEXAI,
			'google': chat_completion_sources.VERTEXAI,
			'mistralai': chat_completion_sources.MISTRALAI,
			'custom': chat_completion_sources.CUSTOM,
			'cohere': chat_completion_sources.COHERE,
			'perplexity': chat_completion_sources.PERPLEXITY,
			'groq': chat_completion_sources.GROQ,
			'deepseek': chat_completion_sources.DEEPSEEK,
			'aimlapi': chat_completion_sources.AIMLAPI,
			'xai': chat_completion_sources.XAI,
			'pollinations': chat_completion_sources.POLLINATIONS,
		};

		const source = apiToSource[profile.api] || profile.api;

		// These sources expect the effort as string
		const reasoningEffortSources = [
			chat_completion_sources.OPENAI,
			chat_completion_sources.CUSTOM,
			chat_completion_sources.XAI,
			chat_completion_sources.AIMLAPI,
			chat_completion_sources.OPENROUTER,
			chat_completion_sources.POLLINATIONS,
			chat_completion_sources.PERPLEXITY,
			chat_completion_sources.COMETAPI,
		];

		if (!reasoningEffortSources.includes(source)) {
			return reasoningEffort;
		}

		// Apply value mapping based on source
		switch (reasoningEffort) {
			case reasoning_effort_types.auto:
				return undefined;
			case reasoning_effort_types.min:
				// Check if we're using OpenAI with a gpt-5 model
				if (source === chat_completion_sources.OPENAI && profile.model?.startsWith('gpt-5')) {
					return 'min';
				}
				return 'low';
			case reasoning_effort_types.max:
				return 'high';
			default:
				return reasoningEffort;
		}
	} catch (error) {
		debug('Error getting reasoning effort for profile:', error);
		// Fallback to current settings
		return oai_settings.reasoning_effort;
	}
}

/**
 * Determine whether to include reasoning content for a profile.
 * Currently only applies to z.ai which expects an explicit thinking flag.
 * @param {string} profileId - The connection profile ID
 * @returns {boolean|undefined} True/false for include_reasoning, or undefined when not applicable
 */
function getIncludeReasoning(profileId) {
	try {
		const profiles = extension_settings?.connectionManager?.profiles || [];
		const profile = profiles.find(p => p.id === profileId);

		if (!profile) {
			debug('Profile not found for include_reasoning:', profileId);
			return undefined;
		}

		if (profile.api !== 'zai') {
			return undefined;
		}

		let includeReasoning = null;

		if (profile.preset) {
			let presetManagerApi = profile.api;
			if (CHAT_COMPLETION_APIS.includes(profile.api) || profile.api === 'openai') {
				presetManagerApi = 'openai';
			}

			const presetManager = getPresetManager(presetManagerApi);
			if (presetManager) {
				if (presetManagerApi === 'openai') {
					const openaiPresets = presetManager.getAllPresets();
					const presetIndex = openaiPresets.indexOf(profile.preset);

					if (presetIndex >= 0 && openai_settings[presetIndex]) {
						includeReasoning = openai_settings[presetIndex].show_thoughts;
						debug('Found include_reasoning from preset:', includeReasoning);
					}
				} else {
					const presetSettings = presetManager.getPresetSettings(profile.preset);
					if (presetSettings && typeof presetSettings.show_thoughts === 'boolean') {
						includeReasoning = presetSettings.show_thoughts;
						debug('Found include_reasoning from preset:', includeReasoning);
					}
				}
			}
		}

		if (includeReasoning === null || includeReasoning === undefined) {
			includeReasoning = oai_settings.show_thoughts;
			debug('Using default include_reasoning:', includeReasoning);
		}

		return Boolean(includeReasoning);
	} catch (error) {
		debug('Error getting include_reasoning for profile:', error);
		return undefined;
	}
}

// Store timeline data
let timelineData = [];

// Flag to track when we're doing internal generations (arc analyzer, queries, etc.)
// This is used to prevent timeline injection during these operations
let isInternalGeneration = false;


// Session-level storage for arc analyzer state (persists until page refresh or chat change)
let arcSessionState = {
    chatId: null,           // To detect chat changes
    arcs: [],               // The analyzed arcs
    completedArcEnds: new Set(),  // Set of chapterEnd values that have been completed
    summarizingArcEnd: null,      // The chapterEnd currently being summarized (null if none)
    currentOverlay: null,         // Reference to currently open popup overlay (for updating from background)
    profileId: null,              // Profile used for this analysis session
};

let arcAnalysisInProgress = false;
let arcAnalysisRequestId = 0;

/**
 * Reset arc session state (call on chat change)
 */
export function resetArcSessionState() {
    arcAnalysisRequestId++;
    arcAnalysisInProgress = false;
    isInternalGeneration = false;
    arcSessionState.currentOverlay?.remove?.();
    arcSessionState = {
        chatId: null,
        arcs: [],
        completedArcEnds: new Set(),
        summarizingArcEnd: null,
        currentOverlay: null,
        profileId: null,
    };
}

let commandArgs;

const infoToast = (text)=>{if (!commandArgs?.quiet) toastr.info(text, "Timeline Memory")};
const doneToast = (text)=>{if (!commandArgs?.quiet) toastr.success(text, "Timeline Memory")};
const oopsToast = (text)=>{if (!commandArgs?.quiet) toastr.warning(text, "Timeline Memory")};
const errorToast = (text)=>{if (!commandArgs?.quiet) toastr.error(text, "Timeline Memory")};

const delay_ms = ()=> {
	return Math.max(500, 60000 / Number(settings.rate_limit));
}
let last_gen_timestamp = 0;


export function getTimelineEntries() {
	return Array.isArray(timelineData) ? [...timelineData] : [];
}

/**
 * Get the max tokens setting for the current connection or a specific profile
 * @param {string} profileId - The connection profile ID (optional)
 * @returns {Promise<number>} The max tokens value
 */
async function getMaxTokensForProfile(profileId) {
	if (!profileId || profileId === 'current') {
		// Use current settings based on active API
		switch (main_api) {
			case 'openai':
			case 'openrouter':
			case 'claude':
			case 'windowai':
			case 'scale':
			case 'ai21':
			case 'makersuite':
			case 'vertexai':
			case 'mistralai':
			case 'custom':
			case 'cohere':
			case 'perplexity':
			case 'groq':
			case '01ai':
			case 'nanogpt':
			case 'deepseek':
			case 'aimlapi':
			case 'xai':
			case 'pollinations':
			case 'moonshot':
			case 'zai':
				// All chat completion sources use openai_max_tokens
				return oai_settings.openai_max_tokens || amount_gen || 2048;
			default:
				return amount_gen || 2048;
		}
	}

	// For specific profiles, try to get from profile settings
	try {
		const profiles = extension_settings?.connectionManager?.profiles || [];
		const profile = profiles.find(p => p.id === profileId);

		if (!profile) {
			debug('Profile not found:', profileId);
			return amount_gen || 2048;
		}

		debug('Found profile:', profile.name, 'API:', profile.api, 'Preset:', profile.preset);

		// If profile has a preset, try to get max tokens from it
		if (profile.preset) {
			// Claude and other chat completion sources use the 'openai' preset manager
			let presetManagerApi = profile.api;

			if (CHAT_COMPLETION_APIS.includes(profile.api) || profile.api === 'openai') {
				presetManagerApi = 'openai';
				debug('Using openai preset manager for chat completion API:', profile.api);
			}

			const presetManager = getPresetManager(presetManagerApi);
			if (!presetManager) {
				debug('No preset manager found for API:', presetManagerApi);
				return amount_gen || 2048;
			}

			// Get preset settings
			let presetSettings = null;

			if (presetManagerApi === 'openai') {
				// For OpenAI-based APIs, we need to get the preset from openai_settings
				const openaiPresets = presetManager.getAllPresets();
				const presetIndex = openaiPresets.indexOf(profile.preset);

				if (presetIndex >= 0 && openai_settings[presetIndex]) {
					presetSettings = openai_settings[presetIndex];
					debug('Found OpenAI preset at index:', presetIndex);
				} else {
					debug('OpenAI preset not found in list:', profile.preset);
					return amount_gen || 2048;
				}
			} else {
				// For other APIs, use the normal method
				presetSettings = presetManager.getPresetSettings(profile.preset);
				if (!presetSettings) {
					debug('No preset settings found for preset:', profile.preset);
					return amount_gen || 2048;
				}
			}

			// Get max tokens from preset based on API type
			let maxTokens = null;
			switch (profile.api) {
				case 'openai':
				case 'openrouter':
				case 'claude':
				case 'windowai':
				case 'scale':
				case 'ai21':
				case 'makersuite':
				case 'vertexai':
				case 'mistralai':
                case 'google':
				case 'custom':
				case 'cohere':
				case 'perplexity':
				case 'groq':
				case '01ai':
				case 'nanogpt':
				case 'deepseek':
				case 'aimlapi':
				case 'xai':
				case 'pollinations':
				case 'moonshot':
				case 'zai':
					// All chat completion sources use openai_max_tokens
					maxTokens = presetSettings.openai_max_tokens;
					debug('Chat completion max tokens (openai_max_tokens):', maxTokens);
					break;
				default:
					// Generic fallback
					maxTokens = presetSettings.max_tokens || presetSettings.max_length || presetSettings.genamt;
					debug('Generic max tokens:', maxTokens);
			}

			if (maxTokens !== null && maxTokens !== undefined) {
				return maxTokens;
			}
		} else {
			debug('Profile has no preset');
		}
	} catch (error) {
		debug('Error getting max tokens for profile:', error);
	}

	return amount_gen || 2048;
}

/**
 * Build override payload for ConnectionManagerRequestService based on profile API
 * @param {string} profileId - The connection profile ID
 * @param {number} maxTokens - The max tokens value
 * @returns {object} Override payload for the request
 */
function buildOverridePayload(profileId, maxTokens) {
	try {
		const profiles = extension_settings?.connectionManager?.profiles || [];
		const profile = profiles.find(p => p.id === profileId);

		if (profile && profile.api === 'openai' && profile.model) {
			// Check if this is a model that needs special parameters
			const needsSpecialParams = profile.model.startsWith('o1') ||
				profile.model.startsWith('o3') ||
				profile.model.startsWith('o4') ||
				profile.model.startsWith('gpt-5');

			if (needsSpecialParams) {
				debug(`Using special parameters for model ${profile.model}`);
				// These models require max_completion_tokens instead of max_tokens
				// and only support temperature=1
				return {
					max_tokens: undefined,  // Remove max_tokens from the payload
					max_completion_tokens: maxTokens,
					temperature: 1,  // Override to default temperature
					top_p: undefined,  // Remove top_p as it may not be supported
					frequency_penalty: undefined,  // Remove frequency_penalty
					presence_penalty: undefined  // Remove presence_penalty
				};
			}
		}
	} catch (error) {
		debug('Error building override payload:', error);
	}

	// Default: let ConnectionManagerRequestService handle it normally
	return {};
}


// Initialize the timeline macro
export function initTimelineMacro() {
	MacrosParser.registerMacro('timeline', () => {
		if (!timelineData || timelineData.length === 0) return '[]';

		// Return structured JSON format
		const jsonTimeline = timelineData.map((chapter, index) => {
			return {
				chapter_id: index + 1,
				message_range: {
					start: chapter.startMsgId,
					end: chapter.endMsgId
				},
				summary: chapter.summary
			};
		});

		// Return as JSON string (MacrosParser will handle the stringification)
		return jsonTimeline;
	}, 'A timeline of summarized chapters from the chat in JSON format');

	// Register the chapter macro - returns all chapter contents with headers
	MacrosParser.registerMacro('chapter', async () => {
		if (!timelineData || timelineData.length === 0) return '';

		const chaptersContent = [];
		
		for (let i = 0; i < timelineData.length; i++) {
			const chapter = timelineData[i];
			const chapterHistory = await getChapterHistory(i + 1);
			
			if (chapterHistory) {
				const chapterContent = chapterHistory.map((it) => `${it.name}: ${it.mes}`).join("\n\n");
				chaptersContent.push(`Chapter: ${i + 1}\n${chapterContent}`);
			}
		}
		
		return chaptersContent.join("\n\n");
	}, 'All chapter contents with headers in order');

    // Register the chapterSummary macro - returns all chapter summaries with headers
    MacrosParser.registerMacro('chapterSummary', () => {
        if (!timelineData || timelineData.length === 0) return '';

		const summaries = timelineData.map((chapter, index) => {
			return `Chapter ${index + 1} Summary: ${chapter.summary}`;
		});

        return summaries.join("\n\n");
    }, 'All chapter summaries with headers in order');

    // Register chapterHistory macro - returns visible chat history as a JSON array of { id, name, role, text }
    MacrosParser.registerMacro('chapterHistory', () => {
        const context = getContext();
        const chat = Array.isArray(context.chat) ? context.chat : [];
        if (!chat.length) return [];
        const items = chat
            .map((m, idx) => ({ m, idx }))
            .filter(({ m }) => !m?.is_system)
            .map(({ m, idx }) => ({
                id: idx,
                name: String(m?.name || (m?.is_user ? context.name1 : context.name2) || ''),
                role: m?.is_user ? 'user' : 'assistant',
                text: String(m?.mes || ''),
            }));
        return items; // Macros engine will stringify this array
    }, 'Visible chat history as JSON array of { id, name, role, text }');


    // Register lastMessageId macro - returns the ID of the most recent message
    MacrosParser.registerMacro('lastMessageId', () => {
        const context = getContext();
        const chat = context.chat || [];
        return Math.max(0, chat.length - 1);
    }, 'The ID of the most recent message in the chat');

    // Register firstIncludedMessageId macro - returns the ID of the first message after the last chapter end
    MacrosParser.registerMacro('firstIncludedMessageId', () => {
        const context = getContext();
        const chat = context.chat || [];
        if (!chat.length) return 0;

        // Find the last chapter end marker
        let lastChapterEnd = -1;
        for (let i = chat.length - 1; i >= 0; i--) {
            if (chat[i].extra?.rmr_chapter) {
                lastChapterEnd = i;
                break;
            }
        }

        // Return the message after the last chapter end, or 0 if no chapters
        return lastChapterEnd >= 0 ? lastChapterEnd + 1 : 0;
    }, 'The ID of the first message in the current chapter (after the last chapter end)');
}

// Extension prompt injection key
const TIMELINE_INJECT_KEY = 'TIMELINE_MEMORY_INJECT';

/**
 * Check if timeline injection should be active.
 * Internal extension generations suppress the injection so the extension does not feed its own output back into itself.
 */
function shouldInjectTimeline() {
    if (isInternalGeneration) {
        debug('Timeline injection skipped: internal generation in progress');
        return false;
    }
    return true;
}

/**
 * Update the timeline injection prompt
 * Called when settings change or timeline data is updated
 */
export function updateTimelineInjection() {
    // Guard: settings not yet loaded (race condition during startup)
    if (!settings) {
        debug('Timeline injection skipped: settings not loaded');
        return;
    }

    if (!settings.inject_enabled) {
        setExtensionPrompt(TIMELINE_INJECT_KEY, '', extension_prompt_types.IN_CHAT, 0);
        debug('Timeline injection disabled');
        return;
    }

    const context = getContext();

    // Build the injection prompt by evaluating macros
    let prompt = settings.inject_prompt || '';

    // Replace timeline-specific macros
    const timelineContext = evaluateMacros('{{timeline}}', {});
    const lastMessageId = evaluateMacros('{{lastMessageId}}', {});
    const firstIncludedMessageId = evaluateMacros('{{firstIncludedMessageId}}', {});

    // Convert to strings if they're arrays/objects
    const timelineStr = typeof timelineContext === 'string' ? timelineContext : JSON.stringify(timelineContext, null, 2);

    prompt = prompt.replace(/{{timeline}}/gi, timelineStr);
    prompt = prompt.replace(/{{lastMessageId}}/gi, String(lastMessageId));
    prompt = prompt.replace(/{{firstIncludedMessageId}}/gi, String(firstIncludedMessageId));

    // Substitute standard params like {{char}}, {{user}}, etc.
    prompt = context.substituteParams(prompt, context.name1, context.name2);

    // Set the extension prompt
    const depth = settings.inject_depth || 0;
    const role = settings.inject_role ?? extension_prompt_roles.SYSTEM;

    // Prevent injection during internal extension generations.
    const injectionFilter = () => shouldInjectTimeline();

    setExtensionPrompt(
        TIMELINE_INJECT_KEY,
        prompt,
        extension_prompt_types.IN_CHAT,
        depth,
        false, // scan for WI
        role,
        injectionFilter
    );

    debug(`Timeline injection updated: depth=${depth}, role=${role}, length=${prompt.length}`);
}

// Load timeline data from chat metadata
export function loadTimelineData() {
	const context = getContext();
	if (context.chatMetadata?.timeline) {
		timelineData = context.chatMetadata.timeline;
	} else {
		timelineData = [];
	}
	// Update injection prompt with new data (if settings are loaded)
	if (settings) {
		updateTimelineInjection();
	}
}

// Save timeline data to chat metadata
function saveTimelineData() {
	const context = getContext();
	if (!context.chatMetadata) {
		context.chatMetadata = {};
	}
	context.chatMetadata.timeline = timelineData;
	context.saveMetadata();

	// Refresh the summaries list in the settings panel
	refreshSummariesList();

	// Update injection prompt with new data
	updateTimelineInjection();
}

// Helper function to refresh the summaries list UI
async function refreshSummariesList() {
	try {
		const { renderSummariesList } = await import('./settings.js');
		renderSummariesList();
	} catch (err) {
		// Settings module might not be fully loaded yet, ignore
		debug('Could not refresh summaries list:', err.message);
	}
}

// Add a chapter to the timeline
function addChapterToTimeline(summary, startMsgId, endMsgId) {
	const newChapter = {
		summary: summary,
		startMsgId: startMsgId,
		endMsgId: endMsgId
	};

	timelineData.push(newChapter);
	saveTimelineData();
	debug('Added chapter to timeline:', newChapter);
}

// Migrate supported legacy timeline entries: plaintext chapter lists and timestamped objects.
export function migrateTimelineData() {
    let migrated = 0;
    let convertedFromPlaintext = false;
    let hadTimestamps = false;
    const context = getContext();

    if (context.chatMetadata?.timeline && typeof context.chatMetadata.timeline === 'string') {
        const plaintextTimeline = context.chatMetadata.timeline;
        const chapterRegex = /Chapter\s+(\d+)\s+\(Messages\s+(\d+)-(\d+)\):\s+(.+?)(?=\n\nChapter\s+\d+|$)/gs;
        const newTimeline = [];
        let match;

        while ((match = chapterRegex.exec(plaintextTimeline)) !== null) {
            newTimeline.push({
                summary: match[4].trim(),
                startMsgId: parseInt(match[2]),
                endMsgId: parseInt(match[3]),
            });
            migrated++;
        }

        if (newTimeline.length > 0) {
            timelineData = newTimeline;
            convertedFromPlaintext = true;
        }
    }

    if (Array.isArray(timelineData) && timelineData.some(chapter => 'timestamp' in chapter)) {
        hadTimestamps = true;
        timelineData = timelineData.map(chapter => {
            if (!('timestamp' in chapter)) return chapter;
            if (!convertedFromPlaintext) migrated++;
            const chapterWithoutTimestamp = { ...chapter };
            delete chapterWithoutTimestamp.timestamp;
            return chapterWithoutTimestamp;
        });
    }

    if (convertedFromPlaintext || hadTimestamps) {
        saveTimelineData();
        debug(`Migration complete: ${migrated} entries updated`);
    }

    return { migrated, hadTimestamps, convertedFromPlaintext };
}

// Remove a chapter from the timeline
export function removeChapterFromTimeline(endMsgId) {
	// Find the chapter with this endMsgId
	const chapterIndex = timelineData.findIndex(chapter => chapter.endMsgId === endMsgId);

	if (chapterIndex === -1) {
		debug('No chapter found with endMsgId:', endMsgId);
		return false;
	}

	// Get the chapter before removing it
	const removedChapter = timelineData[chapterIndex];

	// If hide_chapter is enabled, unhide the messages from this chapter
	if (settings.hide_chapter) {
		const chat = getContext().chat;
		const startIdx = removedChapter.startMsgId === 0 ? 0 : removedChapter.startMsgId + 1;

		// Unhide all messages in the chapter range
		for (let i = startIdx; i <= removedChapter.endMsgId; i++) {
			if (chat[i] && chat[i].is_system === true) {
				// Unhide the message
				chat[i].is_system = false;

				// Also update the visible message element
				const mes_elem = $(`.mes[mesid="${i}"]`);
				if (mes_elem.length) {
					mes_elem.attr('is_system', 'false');
				}
			}
		}

		getContext().saveChat();
	}

	// Remove the chapter from timeline
	timelineData.splice(chapterIndex, 1);
	saveTimelineData();
	debug('Removed chapter from timeline:', removedChapter);

	return removedChapter;
}

// Get a specific chapter's summary
export function getChapterSummary(chapterNumber) {
	if (chapterNumber < 1 || chapterNumber > timelineData.length) {
		return null;
	}
	return timelineData[chapterNumber - 1].summary;
}

// Update a specific chapter's summary
export function updateChapterSummary(chapterNumber, newSummary) {
	if (chapterNumber < 1 || chapterNumber > timelineData.length) {
		return false;
	}
	timelineData[chapterNumber - 1].summary = newSummary;
	saveTimelineData();
	debug('Updated chapter summary:', chapterNumber, newSummary);
	return true;
}

// Get a specific chapter's full chat history
export async function getChapterHistory(chapterNumber) {
	if (chapterNumber < 1 || chapterNumber > timelineData.length) {
		return null;
	}

	const chapter = timelineData[chapterNumber - 1];
	const chat = getContext().chat;

	// Determine the actual start index
	// If startMsgId is 0, start from 0. Otherwise, start from startMsgId + 1 to skip the previous chapter marker
	const actualStartIdx = chapter.startMsgId === 0 ? 0 : chapter.startMsgId + 1;

	debug(`Getting chapter ${chapterNumber} history:`, {
		startMsgId: chapter.startMsgId,
		endMsgId: chapter.endMsgId,
		actualStartIdx: actualStartIdx,
		totalMessages: chapter.endMsgId - actualStartIdx + 1
	});

	// Get messages from the chapter
	const chapterMessages = chat.slice(actualStartIdx, chapter.endMsgId + 1);

	// Process messages for regex/hidden
	const processedMessages = await Promise.all(chapterMessages.map(async (message, index) => {
		let placement = message.is_user ? regex_placement.USER_INPUT : regex_placement.AI_OUTPUT;
		let options = { isPrompt: true, depth: 0 };
		let mes_text = message.is_system ? message.mes : getRegexedString(message.mes, placement, options);
		return {
			...message,
			mes: mes_text
		};
	}));

	// Don't filter out system messages here - they might be hidden chapter messages!
	// The chapter query needs to see ALL messages in the chapter, including those hidden by the extension
	return processedMessages;
}

async function processMessageSlice(mes_id, count=0, start=0) {
	const chat = getContext().chat;
	const length = chat.length;

	// slice to just the history from this message
	let message_history = chat.slice(start, mes_id+1);

	// process for regex/hidden
	message_history = await Promise.all(message_history.map(async (message, index) => {
		let placement = message.is_user ? regex_placement.USER_INPUT : regex_placement.AI_OUTPUT;
		let options = { isPrompt: true, depth: (length - (start+index) - 1) };
		// no point in running the regexing on hidden messages
		let mes_text = message.is_system ? message.mes : getRegexedString(message.mes, placement, options);
		return {
			...message,
			mes: mes_text,
			index: start+index,
		};
  }));

	// filter out hidden messages
	message_history = message_history.filter((it) => {return !it.is_system});
	if (count > 0) {
		count++;
		if (message_history.length > count) {
			// slice it again
			message_history = message_history.slice(-1*count);
		}
	}
	return message_history;
}

async function genSummaryWithSlash(history, id=0, { resummarizeChapterNumber = null } = {}) {
	// Initialize commandArgs if not set
	if (!commandArgs) {
		commandArgs = {};
	}

	// Mark as internal generation to prevent timeline injection
	isInternalGeneration = true;

	try {
		let this_delay = delay_ms() - (Date.now() - last_gen_timestamp);
		debug('delaying', this_delay, "out of", delay_ms());
		if (this_delay > 0) {
			await new Promise(resolve => setTimeout(resolve, this_delay));
		}
		last_gen_timestamp = Date.now();

		if (id > 0) {
			infoToast("Generating summary #"+id+"....");
		}
		// Get timeline context for macro replacement
		// If resummarizing a chapter, only include chapters before the target (the AI shouldn't know about future events)
		let timelineContext;
		if (resummarizeChapterNumber !== null && timelineData && timelineData.length > 0) {
			const chapterIndex = resummarizeChapterNumber - 1;
			// Only include chapters before the target chapter
			const modifiedTimeline = timelineData.slice(0, chapterIndex).map((chapter, index) => {
				return {
					chapter_id: index + 1,
					message_range: {
						start: chapter.startMsgId,
						end: chapter.endMsgId
					},
					summary: chapter.summary
				};
			});
			// Stringify to match the format evaluateMacros would produce
			timelineContext = JSON.stringify(modifiedTimeline);
		} else {
			timelineContext = evaluateMacros('{{timeline}}', {});
		}

		if (typeof timelineContext !== 'string') {
			timelineContext = JSON.stringify(timelineContext, null, 2);
		}

		const prompt_text = settings.memory_prompt_template.replace('{{content}}', history.trim());

		// Replace {{timeline}} macro in prompt
		let finalPrompt = prompt_text.replace(/{{timeline}}/gi, timelineContext);

		// Also substitute standard params like {{char}}, {{user}}, etc.
		const context = getContext();
		finalPrompt = context.substituteParams(finalPrompt, context.name1, context.name2);

		// Process system prompt with macro replacements
		let systemPrompt = '';
		if (settings.memory_system_prompt && settings.memory_system_prompt.trim()) {
			systemPrompt = settings.memory_system_prompt.replace('{{content}}', history.trim());
			// Replace {{timeline}} macro in system prompt
			systemPrompt = systemPrompt.replace(/{{timeline}}/gi, timelineContext);
			// Also substitute standard params like {{char}}, {{user}}, etc.
			systemPrompt = context.substituteParams(systemPrompt, context.name1, context.name2);
		}

		// Determine which profile to use
		const profileId = commandArgs?.profile || settings.profile;

		// Use ConnectionManagerRequestService if a profile is specified
		if (profileId && ConnectionManagerRequestService) {
			debug(`Using ConnectionManagerRequestService with profile: ${profileId}`);

			// Build messages array for the request
			const messages = [];
			if (systemPrompt) {
				messages.push({ role: 'system', content: systemPrompt });
			}
			messages.push({ role: 'user', content: finalPrompt });

			// Get max tokens for the profile
			const maxTokens = await getMaxTokensForProfile(profileId);
			debug(`Using max tokens: ${maxTokens} for profile: ${profileId}`);

			// Build override payload for special cases like OpenAI o1 models
			const overridePayload = buildOverridePayload(profileId, maxTokens);

			// Get the reasoning effort value for this profile
			const reasoningEffort = getReasoningEffort(profileId);

			// Add reasoning_effort to override payload if it exists
			if (reasoningEffort !== undefined) {
				overridePayload.reasoning_effort = reasoningEffort;
			}

			// z.ai requires an explicit flag to return reasoning content
			const includeReasoning = getIncludeReasoning(profileId);
			if (includeReasoning !== undefined) {
				overridePayload.include_reasoning = includeReasoning;
			}

			// Use ConnectionManagerRequestService to send the request
			const result = await ConnectionManagerRequestService.sendRequest(
				profileId,              // profileId
				messages,               // prompt (as messages array)
				maxTokens,              // maxTokens
				{                       // custom options
					includePreset: true,  // Include generation preset from profile
					includeInstruct: true, // Include instruct settings
					stream: false         // Don't stream the response
				},
				overridePayload         // overridePayload with correct parameter names
			);

			// Extract content from response - parse reasoning if needed
			const content = result?.content || result || '';
			const parsed_result = getContext().parseReasoningFromString(content);
			const final_content = parsed_result ? parsed_result.content : content;

			debug('Successfully used ConnectionManagerRequestService for summary');
			return final_content;
		}

		// No profile specified and no fallback available
		throw new Error('No connection profile specified for summary generation');
	} finally {
		// Always reset the flag when done
		isInternalGeneration = false;
	}
}


async function reasoningParser(str, profileId, { strict=true } = {}) {
    const profiles = extension_settings?.connectionManager?.profiles || [];
    const profile = profiles.find(p => p.id === profileId);

    if (!profile) {
        return { reasoning: '', content: str };
    }

    const templateName = profile['reasoning-template'];
    debug('Reasoning template:', templateName);
    const template = reasoning_templates.find(t => t.name === templateName);
    if (template) {
        const regex = new RegExp(`${(strict ? '^\\s*?' : '')}${escapeRegex(template.prefix)}(.*?)${escapeRegex(template.suffix)}`, 's');
        let didReplace = false;
        let reasoning = '';
        let content = String(str).replace(regex, (_match, captureGroup) => {
            didReplace = true;
            reasoning = captureGroup;
            return '';
        });

        if (didReplace) {
            reasoning = trimSpaces(reasoning);
            content = trimSpaces(content);
        }

        return { reasoning, content };
        //const parser = new ReasoningParser(template.prefix, template.suffix, template.separator);
       // const parsed = parser.parse(content);
    }
}

// Query a chapter with a specific question
export async function queryChapter(chapterNumber, query) {
	// Initialize commandArgs if not set
	if (!commandArgs) {
		commandArgs = {};
	}

	// Mark as internal generation to prevent timeline injection
	isInternalGeneration = true;

	try {
		// Check if timeline has any chapters
		if (!timelineData || timelineData.length === 0) {
			const msg = 'No chapters exist in the timeline yet.';
			errorToast(msg);
			return msg;
		}

		// Check if chapter is within valid range
		if (chapterNumber < 1 || chapterNumber > timelineData.length) {
			const msg = `Chapter ${chapterNumber} does not exist. Valid chapter range is 1-${timelineData.length}.`;
			errorToast(msg);
			return msg;
		}

		const chapterHistory = await getChapterHistory(chapterNumber);
		if (!chapterHistory) {
			const msg = `Chapter ${chapterNumber} not found.`;
			errorToast(msg);
			return msg;
		}

		const chapter = timelineData[chapterNumber - 1];
		debug(`Querying chapter ${chapterNumber}:`, chapter);
		debug(`Chapter history length: ${chapterHistory.length} messages`);

		const timelineContext = evaluateMacros('{{timeline}}', {});
		const timelineStr = typeof timelineContext === 'string' ? timelineContext : JSON.stringify(timelineContext, null, 2);

		// Format the chapter history - this is ALL messages from the chapter
		const chapterContext = chapterHistory.map((it) => `${it.name}: ${it.mes}`).join("\n\n");

		debug(`Chapter context length: ${chapterContext.length} characters`);
		debug(`Timeline context length: ${timelineStr.length} characters`);
		debug(`Query: ${query}`);

		// Build the prompt - for now, use simple string replacement to ensure it works
		let prompt = settings.chapter_query_prompt_template;

		// Replace macros in order - most specific first
		prompt = prompt.replace(/{{timeline}}/gi, timelineStr);
		prompt = prompt.replace(/{{chapter}}/gi, chapterContext);
		// Also replace {{chapterSummary}} with the actual chapter summary
		prompt = prompt.replace(/{{chapterSummary}}/gi, chapter.summary);
		prompt = prompt.replace(/{{query}}/gi, query);

		// Then use substituteParams for any remaining standard macros like {{char}}, {{user}}, etc.
		const context = getContext();
		prompt = context.substituteParams(prompt, context.name1, context.name2);

		// Process system prompt with the same macro replacements
		let systemPrompt = '';
		if (settings.chapter_query_system_prompt && settings.chapter_query_system_prompt.trim()) {
			systemPrompt = settings.chapter_query_system_prompt;
			// Replace the same macros in system prompt
			systemPrompt = systemPrompt.replace(/{{timeline}}/gi, timelineStr);
			systemPrompt = systemPrompt.replace(/{{chapter}}/gi, chapterContext);
			// Also replace {{chapterSummary}} with the actual chapter summary
			systemPrompt = systemPrompt.replace(/{{chapterSummary}}/gi, chapter.summary);
			systemPrompt = systemPrompt.replace(/{{query}}/gi, query);
			// Also substitute standard params
			systemPrompt = context.substituteParams(systemPrompt, context.name1, context.name2);
		}

		debug(`Final prompt length: ${prompt.length} characters`);
		debug(`System prompt length: ${systemPrompt.length} characters`);

		infoToast(`Querying chapter ${chapterNumber}...`);

		// Use ConnectionManagerRequestService if a profile is specified
		if (settings.query_profile && ConnectionManagerRequestService) {
			debug(`Using ConnectionManagerRequestService with profile: ${settings.query_profile}`);

			// Build messages array for the request
			const messages = [];
			if (systemPrompt) {
				messages.push({ role: 'system', content: systemPrompt });
			}
			messages.push({ role: 'user', content: prompt });

			// Get max tokens for the profile
			const maxTokens = await getMaxTokensForProfile(settings.query_profile);
			debug(`Using max tokens: ${maxTokens} for profile: ${settings.query_profile}`);

			// Build override payload for special cases like OpenAI o1 models
			const overridePayload = buildOverridePayload(settings.query_profile, maxTokens);

			// Get the reasoning effort value for this profile
			const reasoningEffort = getReasoningEffort(settings.query_profile);

			// Add reasoning_effort to override payload if it exists
			if (reasoningEffort !== undefined) {
				overridePayload.reasoning_effort = reasoningEffort;
			}
			const includeReasoning = getIncludeReasoning(settings.query_profile);
			if (includeReasoning !== undefined) {
				overridePayload.include_reasoning = includeReasoning;
			}

			// Use ConnectionManagerRequestService to send the request
			const result = await ConnectionManagerRequestService.sendRequest(
				settings.query_profile,  // profileId
				messages,                // prompt (as messages array)
				maxTokens,               // maxTokens
				{                        // custom options
					includePreset: true, // Include generation preset from profile
					stream: false        // Don't stream the response
				},
				overridePayload          // overridePayload with correct parameter names
			);

			// Extract content from response - parse reasoning if needed
			const content = result?.content || result || '';
			const parsed_reasoning = await reasoningParser(content, settings.query_profile);
			const final_content = parsed_reasoning ? parsed_reasoning.content : content;
			debug('Successfully used ConnectionManagerRequestService for query');
			return final_content;
		}

		// No profile specified and no fallback available
		throw new Error('No connection profile specified for query');
	} catch (error) {
		errorToast('Error using connection profile for query');
		debug('ConnectionManagerRequestService error:', error);
		throw new Error(`Failed to generate query response: ${error.message}`);
	} finally {
		// Always reset the flag when done
		isInternalGeneration = false;
	}
}

// Query multiple chapters with a specific question
export async function queryChapters(startChapter, endChapter, query) {
	// Initialize commandArgs if not set
	if (!commandArgs) {
		commandArgs = {};
	}

	// Mark as internal generation to prevent timeline injection
	isInternalGeneration = true;

	try {
		// Check if timeline has any chapters
		if (!timelineData || timelineData.length === 0) {
			const msg = 'No chapters exist in the timeline yet.';
			errorToast(msg);
			return msg;
		}

		// Validate chapter range
		if (startChapter < 1 || startChapter > timelineData.length) {
			const msg = `Start chapter ${startChapter} does not exist. Valid chapter range is 1-${timelineData.length}.`;
			errorToast(msg);
			return msg;
		}
		if (endChapter < 1 || endChapter > timelineData.length) {
			const msg = `End chapter ${endChapter} does not exist. Valid chapter range is 1-${timelineData.length}.`;
			errorToast(msg);
			return msg;
		}
		if (startChapter > endChapter) {
			const msg = `Invalid range: start chapter ${startChapter} must be before or equal to end chapter ${endChapter}.`;
			errorToast(msg);
			return msg;
		}

		debug(`Querying chapters ${startChapter} to ${endChapter}`);

		// Collect all chapter histories and summaries
		const chaptersData = [];
		const chapterSummaries = [];

		for (let i = startChapter; i <= endChapter; i++) {
			const chapterHistory = await getChapterHistory(i);
			if (!chapterHistory) {
				const msg = `Chapter ${i} not found.`;
				errorToast(msg);
				return msg;
			}

			const chapter = timelineData[i - 1];
			chaptersData.push({
				number: i,
				history: chapterHistory,
				summary: chapter.summary
			});
			chapterSummaries.push(`Chapter ${i} Summary: ${chapter.summary}`);
		}

		const timelineContext = evaluateMacros('{{timeline}}', {});
		const timelineStr = typeof timelineContext === 'string' ? timelineContext : JSON.stringify(timelineContext, null, 2);

		// Format all chapters with headers
		const allChaptersContext = chaptersData.map(chapterData => {
			const chapterContent = chapterData.history.map((it) => `${it.name}: ${it.mes}`).join("\n\n");
			return `Chapter: ${chapterData.number}\n${chapterContent}`;
		}).join("\n\n");

		// Format all summaries with headers
		const allSummariesContext = chapterSummaries.join("\n\n");

		debug(`Total chapters context length: ${allChaptersContext.length} characters`);
		debug(`Timeline context length: ${timelineStr.length} characters`);
		debug(`Query: ${query}`);

		// Build the prompt - use simple string replacement to ensure it works
		let prompt = settings.chapter_query_prompt_template;

		// Replace macros in order - most specific first
		prompt = prompt.replace(/{{timeline}}/gi, timelineStr);
		prompt = prompt.replace(/{{chapter}}/gi, allChaptersContext);
		// Replace {{chapterSummary}} with all chapter summaries
		prompt = prompt.replace(/{{chapterSummary}}/gi, allSummariesContext);
		prompt = prompt.replace(/{{query}}/gi, query);

		// Then use substituteParams for any remaining standard macros like {{char}}, {{user}}, etc.
		const context = getContext();
		prompt = context.substituteParams(prompt, context.name1, context.name2);

		// Process system prompt with the same macro replacements
		let systemPrompt = '';
		if (settings.chapter_query_system_prompt && settings.chapter_query_system_prompt.trim()) {
			systemPrompt = settings.chapter_query_system_prompt;
			// Replace the same macros in system prompt
			systemPrompt = systemPrompt.replace(/{{timeline}}/gi, timelineStr);
			systemPrompt = systemPrompt.replace(/{{chapter}}/gi, allChaptersContext);
			// Replace {{chapterSummary}} with all chapter summaries
			systemPrompt = systemPrompt.replace(/{{chapterSummary}}/gi, allSummariesContext);
			systemPrompt = systemPrompt.replace(/{{query}}/gi, query);
			// Also substitute standard params
			systemPrompt = context.substituteParams(systemPrompt, context.name1, context.name2);
		}

		debug(`Final prompt length: ${prompt.length} characters`);
		debug(`System prompt length: ${systemPrompt.length} characters`);

		const chapterRange = startChapter === endChapter ? `chapter ${startChapter}` : `chapters ${startChapter}-${endChapter}`;
		infoToast(`Querying ${chapterRange}...`);

		// Use ConnectionManagerRequestService if a profile is specified
		if (settings.query_profile && ConnectionManagerRequestService) {
			debug(`Using ConnectionManagerRequestService with profile: ${settings.query_profile}`);

			// Build messages array for the request
			const messages = [];
			if (systemPrompt) {
				messages.push({ role: 'system', content: systemPrompt });
			}
			messages.push({ role: 'user', content: prompt });

			// Get max tokens for the profile
			const maxTokens = await getMaxTokensForProfile(settings.query_profile);
			debug(`Using max tokens: ${maxTokens} for profile: ${settings.query_profile}`);

			// Build override payload for special cases like OpenAI o1 models
			const overridePayload = buildOverridePayload(settings.query_profile, maxTokens);

			// Get the reasoning effort value for this profile
			const reasoningEffort = getReasoningEffort(settings.query_profile);

			// Add reasoning_effort to override payload if it exists
			if (reasoningEffort !== undefined) {
				overridePayload.reasoning_effort = reasoningEffort;
			}
			const includeReasoning = getIncludeReasoning(settings.query_profile);
			if (includeReasoning !== undefined) {
				overridePayload.include_reasoning = includeReasoning;
			}

			// Use ConnectionManagerRequestService to send the request
			const result = await ConnectionManagerRequestService.sendRequest(
				settings.query_profile,  // profileId
				messages,                // prompt (as messages array)
				maxTokens,               // maxTokens
				{                        // custom options
					includePreset: true, // Include generation preset from profile
					stream: false        // Don't stream the response
				},
				overridePayload          // overridePayload with correct parameter names
			);

			// Extract content from response - parse reasoning if needed
			const content = result?.content || result || '';
			const parsed_reasoning = await reasoningParser(content, settings.query_profile);
			const final_content = parsed_reasoning ? parsed_reasoning.content : content;
			debug('Successfully used ConnectionManagerRequestService for query');
			return final_content;
		}

		// No profile specified and no fallback available
		throw new Error('No connection profile specified for query');
	} catch (error) {
		errorToast('Error using connection profile for query');
		debug('ConnectionManagerRequestService error:', error);
		throw new Error(`Failed to generate query response: ${error.message}`);
	} finally {
		// Always reset the flag when done
		isInternalGeneration = false;
	}
}

async function summarizeHistoryEntries(message_history, { targetMessageId, hideAfter = false, resummarizeChapterNumber = null } = {}) {
	if (!Array.isArray(message_history) || message_history.length === 0) {
		oopsToast("No visible chapter content! Skipping summary.");
		return "";
	}

	const max_tokens = getContext().maxContext - 100; // reserve space for instructions
	const getTokenCount = getContext().getTokenCountAsync;

	let chunks = [];
	let current = "";
	for (const mes of message_history) {
		const speaker = mes?.name ?? '';
		const content = mes?.mes ?? '';
		const mes_text = speaker.length ? `${speaker}: ${content}` : content;
		const next_text = current ? `${current}\n\n${mes_text}` : mes_text;
		const tokens = await getTokenCount((current || "") + mes_text);
		if (tokens > max_tokens && current.length) {
			chunks.push(current);
			current = mes_text;
		} else if (tokens > max_tokens) {
			// chunk would overflow even on first message; push as-is to avoid infinite loop
			chunks.push(mes_text);
			current = "";
		} else {
			current = next_text;
		}
	}
	if (current.length) chunks.push(current);

	let final_context;
	if (chunks.length === 1) {
		final_context = chunks[0];
	} else if (chunks.length > 1) {
		infoToast(`Generating summaries for ${chunks.length} chunks....`);
		const chunk_sums = [];
		let cid = 0;
		while (cid < chunks.length) {
			const chunk_sum = await genSummaryWithSlash(chunks[cid], Number(cid) + 1, { resummarizeChapterNumber });
			if (chunk_sum.length > 0) {
				chunk_sums.push(chunk_sum);
				cid++;
			} else {
				const result = await getContext().Popup.show.text(
					"Timeline Memory",
					"There was an error generating a summary for chunk #" + (Number(cid) + 1),
					{ okButton: 'Retry', cancelButton: 'Cancel' });
				if (result !== 1) return "";
			}
		}
		final_context = chunk_sums.join("\n\n");
		if (settings.add_chunk_summaries && targetMessageId !== undefined) {
			await runSlashCommand(`/comment at=${targetMessageId + 1} <details class="rmr-summary-chunks"><summary>Chunk Summaries</summary>${final_context}</details>`);
		}
	} else {
		oopsToast("No visible chapter content! Skipping summary.");
		return "";
	}

	if (!final_context?.length) {
		oopsToast("No final content - skipping summary.");
		return "";
	}

	infoToast("Generating chapter summary....");
	const result = await genSummaryWithSlash(final_context, 0, { resummarizeChapterNumber });
	const trimmedResult = typeof result === 'string' ? result.trim() : '';

	if (trimmedResult.length > 0 && hideAfter && settings.hide_chapter) {
		const chat = getContext().chat;
		for (const mes of message_history) {
			if (mes?.index === undefined) continue;
			chat[mes.index].is_system = true;
			const mes_elem = $(`.mes[mesid="${mes.index}"]`);
			if (mes_elem.length) mes_elem.attr('is_system', 'true');
		}
		getContext().saveChat();
	}

	if (!trimmedResult.length) {
		oopsToast("No final content - skipping summary.");
	}

	return trimmedResult;
}

async function generateChapterSummary(mes_id) {
	const chat = getContext().chat;
	// slice to just the history from this message
	// slice to messages since the last chapter end, if there was one
	let last_end = chat.slice(0, mes_id + 1).findLastIndex((it) => it.extra?.rmr_chapter);
	if (last_end < 0) { last_end = 0; }
	const memory_history = await processMessageSlice(mes_id, 0, last_end);

	return await summarizeHistoryEntries(memory_history, { targetMessageId: mes_id, hideAfter: true });
}

// Simplified chapter summarization - just creates a summary
// Accepts either a message ID (number) or a jQuery element for backwards compatibility
export async function summarizeChapter(messageOrId, options={}) {
	commandArgs = options;
	// Accept either a message ID (number) or a jQuery element
	const mes_id = typeof messageOrId === 'number'
		? messageOrId
		: Number(messageOrId.attr('mesid'));
	const chat = getContext().chat;

	// Find the last chapter end marker
	let last_end = chat.slice(0, mes_id + 1).findLastIndex((it) => it.extra?.rmr_chapter);
	if (last_end < 0) { last_end = 0; }

	const summary = await generateChapterSummary(mes_id);
	if (summary.length === 0) {
		errorToast("Chapter summary returned empty!");
		return;
	}

	// Add to timeline
	addChapterToTimeline(summary, last_end, mes_id);

	// Mark chapter end
	chat[mes_id].extra.rmr_chapter = true;
	getContext().saveChat();
	// Toggle highlight only if message is rendered (may not be visible in DOM)
	const highlightEl = $(`.mes[mesid="${mes_id}"] .rmr-button.fa-circle-stop`);
	if (highlightEl.length > 0) {
		toggleChapterHighlight(highlightEl, mes_id);
	}

	doneToast(`Chapter ${timelineData.length} added to timeline.`);
	return summary;
}

// Alias for backward compatibility
export async function endChapter(message, options={}) {
	return summarizeChapter(message, options);
}

export async function resummarizeChapter(chapterNumber, options = {}) {
	commandArgs = options;
	loadTimelineData();
	if (!timelineData || timelineData.length === 0) {
		oopsToast("No chapters available to re-summarize.");
		return "";
	}

	if (chapterNumber < 1 || chapterNumber > timelineData.length) {
		errorToast(`Chapter ${chapterNumber} not found.`);
		return "";
	}

	const chapterIndex = chapterNumber - 1;
	const chapter = timelineData[chapterIndex];
	const chat = getContext().chat;

	const startIdx = chapter.startMsgId === 0 ? 0 : chapter.startMsgId + 1;
	const endIdx = chapter.endMsgId;
	if (endIdx >= chat.length) {
		errorToast(`Chapter ${chapterNumber} references messages that are no longer available.`);
		return "";
	}

	const rawHistory = chat.slice(startIdx, endIdx + 1);
	if (!rawHistory.length) {
		oopsToast("No visible chapter content! Skipping summary.");
		return "";
	}

	const processedHistory = await Promise.all(rawHistory.map(async (message, offset) => {
		const absoluteIndex = startIdx + offset;
		let placement = message.is_user ? regex_placement.USER_INPUT : regex_placement.AI_OUTPUT;
		const depth = Math.max(0, chat.length - absoluteIndex - 1);
		const options = { isPrompt: true, depth };
		const original = message?.mes ?? '';
		const mes_text = message.is_system ? original : getRegexedString(original, placement, options);
		return {
			...message,
			mes: mes_text,
			index: absoluteIndex,
		};
	}));

	const summary = await summarizeHistoryEntries(processedHistory, { targetMessageId: endIdx, hideAfter: false, resummarizeChapterNumber: chapterNumber });
	if (!summary.length) {
		return "";
	}

	timelineData[chapterIndex].summary = summary;
	saveTimelineData();
	doneToast(`Chapter ${chapterNumber} summary updated.`);
	return summary;
}


// ---- Arc Analyzer ----

function stripJsonFences(text) {
    if (typeof text !== 'string') return '';
    const trimmed = text.trim().replace(/^\uFEFF/, '');
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    return fenced?.[1]?.trim() || trimmed;
}

function parseJsonCandidate(text) {
    const cleaned = stripJsonFences(text);
    const attempts = [cleaned];

    // Models sometimes wrap the array in prose or in an object such as { "arcs": [...] }.
    const firstArray = cleaned.indexOf('[');
    const lastArray = cleaned.lastIndexOf(']');
    if (firstArray >= 0 && lastArray > firstArray) {
        attempts.push(cleaned.slice(firstArray, lastArray + 1));
    }

    const firstObject = cleaned.indexOf('{');
    const lastObject = cleaned.lastIndexOf('}');
    if (firstObject >= 0 && lastObject > firstObject) {
        attempts.push(cleaned.slice(firstObject, lastObject + 1));
    }

    for (const candidate of [...new Set(attempts)]) {
        try {
            return JSON.parse(candidate);
        } catch (_) {
            // A trailing comma is a common otherwise-valid model formatting error.
            try {
                return JSON.parse(candidate.replace(/,\s*([}\]])/g, '$1'));
            } catch (_) { /* try next candidate */ }
        }
    }

    return null;
}

function unwrapArcItems(parsed) {
    if (Array.isArray(parsed)) return parsed;
    if (!parsed || typeof parsed !== 'object') return [];

    const preferredKeys = ['arcs', 'chapters', 'suggestions', 'results', 'items'];
    for (const key of preferredKeys) {
        if (Array.isArray(parsed[key])) return parsed[key];
    }

    // Accept one valid-looking object as a single suggestion.
    const hasEndpoint = ['chapterEnd', 'chapter_end', 'endMessageId', 'end_message_id', 'endpoint', 'messageId', 'message_id', 'end']
        .some(key => parsed[key] !== undefined);
    return hasEndpoint ? [parsed] : [];
}

function parseEndpoint(value) {
    if (Number.isInteger(value)) return value;
    if (typeof value === 'number' && Number.isFinite(value)) return Math.trunc(value);
    const match = String(value ?? '').match(/-?\d+/);
    return match ? Number(match[0]) : NaN;
}

function getArcField(item, keys) {
    for (const key of keys) {
        const value = item?.[key];
        if (value !== undefined && value !== null) return value;
    }
    return undefined;
}

function validateArcItems(items, allowedIds = null) {
    if (!Array.isArray(items)) return [];
    const context = getContext();
    const maxId = (context.chat?.length ?? 1) - 1;
    const allowed = allowedIds && typeof allowedIds.has === 'function' ? allowedIds : null;
    const seen = new Set();

    return items
        .map((item, index) => {
            const chapterEnd = parseEndpoint(getArcField(item, [
                'chapterEnd', 'chapter_end', 'endMessageId', 'end_message_id',
                'endpoint', 'messageId', 'message_id', 'end',
            ]));
            const validId = Number.isInteger(chapterEnd)
                && chapterEnd >= 0
                && chapterEnd <= maxId
                && (!allowed || allowed.has(chapterEnd));
            if (!validId || seen.has(chapterEnd)) return null;

            const title = String(getArcField(item, ['title', 'arcTitle', 'arc_title', 'name']) ?? '').trim();
            const summary = String(getArcField(item, ['summary', 'arcSummary', 'arc_summary', 'description']) ?? '').trim();
            const justification = String(getArcField(item, ['justification', 'reason', 'rationale']) ?? '').trim();
            if (!title || !summary) return null;

            seen.add(chapterEnd);
            return { title, summary, justification, chapterEnd, _idx: index };
        })
        .filter(Boolean)
        .sort((a, b) => a.chapterEnd - b.chapterEnd);
}

function describeError(error) {
    const messages = [];
    let current = error;
    while (current && messages.length < 4) {
        if (current.message && !messages.includes(current.message)) messages.push(current.message);
        current = current.cause;
    }
    return messages.join(': ') || String(error || 'Unknown error');
}

function extractResponseContent(result) {
    if (typeof result === 'string') return result;
    if (!result || typeof result !== 'object') return '';
    return String(
        result.content
        ?? result.text
        ?? result.response
        ?? result.message?.content
        ?? result.choices?.[0]?.message?.content
        ?? '',
    );
}

function getCurrentChapterStartIndex() {
    const context = getContext();
    const chat = Array.isArray(context.chat) ? context.chat : [];
    let lastEnd = -1;

    if (Array.isArray(timelineData) && timelineData.length) {
        const storedEnd = Number(timelineData[timelineData.length - 1]?.endMsgId);
        if (Number.isInteger(storedEnd)) lastEnd = Math.max(lastEnd, storedEnd);
    }

    for (let index = chat.length - 1; index >= 0; index--) {
        if (chat[index]?.extra?.rmr_chapter) {
            lastEnd = Math.max(lastEnd, index);
            break;
        }
    }

    return Math.min(chat.length, lastEnd + 1);
}

function getCurrentChapterMessages(startIndex = getCurrentChapterStartIndex()) {
    const context = getContext();
    const chat = Array.isArray(context.chat) ? context.chat : [];
    return chat
        .map((message, id) => ({ message, id }))
        .filter(({ message, id }) => id >= startIndex && !message?.is_system && String(message?.mes ?? '').trim())
        .map(({ message, id }) => ({
            id,
            name: String(message?.name || (message?.is_user ? context.name1 : context.name2) || ''),
            role: message?.is_user ? 'user' : 'assistant',
            text: String(message?.mes || ''),
        }));
}

function getTimelineForArcPrompt() {
    if (!Array.isArray(timelineData) || !timelineData.length) return '[]';
    return JSON.stringify(timelineData.map((chapter, index) => ({
        chapter_id: index + 1,
        message_range: { start: chapter.startMsgId, end: chapter.endMsgId },
        summary: chapter.summary,
    })), null, 2);
}

function applyArcPromptMacros(template, history, timeline, context) {
    const historyPlaceholder = '[[RMR_ARC_HISTORY_PLACEHOLDER]]';
    const timelinePlaceholder = '[[RMR_ARC_TIMELINE_PLACEHOLDER]]';
    let output = String(template || '')
        .replace(/{{chapterHistory}}/gi, historyPlaceholder)
        .replace(/{{timeline}}/gi, timelinePlaceholder);
    output = context.substituteParams(output, context.name1, context.name2);
    return output
        .replaceAll(historyPlaceholder, history)
        .replaceAll(timelinePlaceholder, timeline);
}

async function buildArcRequest(profileId) {
    const context = getContext();
    const allMessages = getCurrentChapterMessages();
    if (allMessages.length < 2) {
        throw new Error('The current chapter does not contain enough visible messages to analyze.');
    }

    const timeline = getTimelineForArcPrompt();
    const maxTokens = await getMaxTokensForProfile(profileId);
    const maxContext = Math.max(2048, Number(context.maxContext) || 32768);
    const outputReserve = Math.min(Math.max(1024, maxTokens), Math.floor(maxContext * 0.35));
    const inputBudget = Math.max(1024, maxContext - outputReserve - 512);
    let includedMessages = allMessages;

    const build = (messages) => {
        const history = JSON.stringify(messages, null, 2);
        const allowedIds = messages.map(message => message.id);
        const finalReminder = `\n\n# REQUIRED OUTPUT\nReturn ONLY a JSON array. Every chapterEnd must be one of these exact message IDs: ${allowedIds.join(', ')}. Do not use chapter IDs or IDs from the timeline. No prose and no code fences.`;
        const userPrompt = applyArcPromptMacros(settings.arc_analyzer_prompt_template, history, timeline, context) + finalReminder;
        const systemPrompt = applyArcPromptMacros(settings.arc_analyzer_system_prompt, history, timeline, context);
        const messagesPayload = [];
        if (systemPrompt.trim()) messagesPayload.push({ role: 'system', content: systemPrompt });
        messagesPayload.push({ role: 'user', content: userPrompt });
        return { messagesPayload, allowedIds, history };
    };

    let request = build(includedMessages);
    if (typeof context.getTokenCountAsync === 'function') {
        const countTokens = async (payload) => {
            const combined = payload.map(message => `${message.role}:\n${message.content}`).join('\n\n');
            return Number(await context.getTokenCountAsync(combined)) || 0;
        };

        let tokenCount = await countTokens(request.messagesPayload);
        if (tokenCount > inputBudget && includedMessages.length > 2) {
            // Keep the largest recent suffix that fits. Endpoint selection benefits most from recent scene transitions.
            let low = 0;
            let high = includedMessages.length - 2;
            let best = includedMessages.length - 2;
            while (low <= high) {
                const mid = Math.floor((low + high) / 2);
                const candidate = build(allMessages.slice(mid));
                const candidateCount = await countTokens(candidate.messagesPayload);
                if (candidateCount <= inputBudget) {
                    best = mid;
                    high = mid - 1;
                    request = candidate;
                    tokenCount = candidateCount;
                } else {
                    low = mid + 1;
                }
            }
            includedMessages = allMessages.slice(best);
            request = build(includedMessages);
            tokenCount = await countTokens(request.messagesPayload);
            oopsToast(`Arc Analyzer limited this pass to the most recent ${includedMessages.length} of ${allMessages.length} current-chapter messages to fit the context window.`);
        }
        if (tokenCount > inputBudget) {
            throw new Error('The two most recent visible messages are too large for the current context window. Use a larger-context Arc Analyzer profile or create the chapter manually.');
        }
    }

    return {
        ...request,
        maxTokens,
        allowedIdSet: new Set(request.allowedIds),
        firstAnalyzedId: request.allowedIds[0],
        lastAnalyzedId: request.allowedIds[request.allowedIds.length - 1],
    };
}

async function parseArcResponse(result, profileId, allowedIdSet) {
    const content = extractResponseContent(result);
    const nativeParsed = getContext().parseReasoningFromString?.(content);
    const withoutNativeReasoning = nativeParsed?.content ?? content;
    const profileParsed = await reasoningParser(withoutNativeReasoning, profileId, { strict: false });
    const finalContent = profileParsed?.content ?? withoutNativeReasoning;
    const parsed = parseJsonCandidate(finalContent);
    const arcs = validateArcItems(unwrapArcItems(parsed), allowedIdSet);

    if (!arcs.length) {
        const preview = String(finalContent || content).replace(/\s+/g, ' ').slice(0, 500);
        console.warn('[Timeline Memory] Arc Analyzer returned no usable suggestions.', {
            parsed,
            allowedIds: [...allowedIdSet],
            responsePreview: preview,
        });
        throw new Error(`The model returned no usable arc suggestions${preview ? `. Response began: ${preview}` : ''}`);
    }

    return arcs;
}

function _sanitize(text) {
    try {
        if (typeof DOMPurify !== 'undefined') return DOMPurify.sanitize(String(text ?? ''));
    } catch (_) { /* ignore */ }
    return String(text ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]));
}

/**
 * Get the most recent message ID
 * @returns {number} The index of the last message, or 0 if chat is empty
 */
function getMostRecentMessageId() {
    const context = getContext();
    const chat = context.chat || [];
    return Math.max(0, chat.length - 1);
}

/**
 * Fetch arcs from the API (without showing popup or managing session state)
 * @param {string|null} profileOverride - Optional profile ID override
 * @returns {Promise<Array>} Array of validated arc objects
 */
async function fetchArcsFromAPI(profileOverride = null) {
    const profileId = profileOverride || settings.arc_profile;
    if (!profileId) throw new Error('No Arc Analyzer profile is selected.');

    const request = await buildArcRequest(profileId);
    const overridePayload = buildOverridePayload(profileId, request.maxTokens);
    const reasoningEffort = getReasoningEffort(profileId);
    if (reasoningEffort !== undefined) overridePayload.reasoning_effort = reasoningEffort;
    const includeReasoning = getIncludeReasoning(profileId);
    if (includeReasoning !== undefined) overridePayload.include_reasoning = includeReasoning;

    const result = await ConnectionManagerRequestService.sendRequest(
        profileId,
        request.messagesPayload,
        request.maxTokens,
        { includePreset: true, includeInstruct: true, stream: false },
        overridePayload,
    );

    return {
        arcs: await parseArcResponse(result, profileId, request.allowedIdSet),
        profileId,
        firstAnalyzedId: request.firstAnalyzedId,
        lastAnalyzedId: request.lastAnalyzedId,
    };
}

/**
 * Show the arc analyzer popup with persistent display
 * @param {Array} arcs - Array of arc objects from the analyzer
 */
async function showArcPopup(arcs) {
    const context = getContext();
    const Popup = context.Popup;

    if (!Array.isArray(arcs) || arcs.length === 0) {
        await Popup.show.text('Arc Analyzer', 'No valid arcs found.');
        return;
    }

    // Get current position info
    const firstVisibleId = getCurrentChapterStartIndex();
    const mostRecentId = getMostRecentMessageId();

    // Filter out arcs that are now before the first visible message (negative range)
    // This handles the case where user closed popup, summarization completed, and now reopens
    const filteredArcs = arcs.filter(arc => {
        const messageCount = arc.chapterEnd - firstVisibleId + 1;
        return messageCount > 0;
    });

    // Update session state with filtered arcs
    arcSessionState.arcs = filteredArcs;

    if (filteredArcs.length === 0) {
        await Popup.show.text('Arc Analyzer', translate('All arcs have been processed. Run Re-analyze for new arcs.', 'rmr_arc_all_processed'));
        return;
    }

    // Check if there's an active summarization
    const isSummarizing = arcSessionState.summarizingArcEnd !== null;

    // Create custom popup HTML
    const overlayEl = document.createElement('div');
    overlayEl.className = 'rmr-arc-popup-overlay';
    overlayEl.innerHTML = `
        <div class="rmr-arc-popup${isSummarizing ? ' loading' : ''}">
            <div class="rmr-arc-popup-header">
                <span class="rmr-arc-popup-title">Arc Analyzer</span>
                <span class="rmr-arc-popup-position">
                    Current chapter start: <strong id="rmr-arc-first-visible">${firstVisibleId}</strong> |
                    Most recent: <strong id="rmr-arc-most-recent">${mostRecentId}</strong>
                </span>
                <div class="rmr-arc-popup-actions">
                    <button class="menu_button rmr-arc-reanalyze-btn" title="Run fresh analysis">
                        <i class="fa-solid fa-rotate"></i> ${translate('Re-analyze', 'rmr_arc_reanalyze')}
                    </button>
                </div>
                <button class="rmr-arc-popup-close" title="Close">×</button>
            </div>
            <div class="rmr-arc-popup-body">
                <div class="rmr-arc-list" id="rmr-arc-list"></div>
            </div>
            <div class="rmr-arc-popup-loading${isSummarizing ? ' active' : ''}" id="rmr-arc-loading">
                <i class="fa-solid fa-gear fa-spin"></i>
                <span>Summarizing chapter...</span>
            </div>
        </div>
    `;

    // Build arc items
    const arcListEl = overlayEl.querySelector('#rmr-arc-list');

    for (const arc of filteredArcs) {
        const messageCount = arc.chapterEnd - firstVisibleId + 1;
        const isCompleted = arcSessionState.completedArcEnds.has(arc.chapterEnd);
        const isSummarizingThis = arcSessionState.summarizingArcEnd === arc.chapterEnd;
        const arcItem = document.createElement('div');
        arcItem.className = 'rmr-arc-item' + (isCompleted ? ' completed' : '');
        arcItem.dataset.arcEnd = arc.chapterEnd;
        arcItem.innerHTML = `
            <div class="rmr-arc-item-header">
                <span class="rmr-arc-item-title">${_sanitize(arc.title)}</span>
                <span class="rmr-arc-item-meta">
                    End @ <strong>${arc.chapterEnd}</strong>
                    (<span class="rmr-arc-item-count">${messageCount}</span> messages)
                </span>
            </div>
            <div class="rmr-arc-item-summary">${_sanitize(arc.summary)}</div>
            ${arc.justification ? `<div class="rmr-arc-item-justification"><i>${_sanitize(arc.justification)}</i></div>` : ''}
            <button class="menu_button rmr-arc-item-btn" ${isCompleted || isSummarizingThis ? 'disabled' : ''}>${isCompleted ? '✓ Completed' : (isSummarizingThis ? 'Summarizing...' : 'Create Chapter Here')}</button>
        `;

        // Button click handler
        const btn = arcItem.querySelector('.rmr-arc-item-btn');
        btn.addEventListener('click', async () => {
            // Prevent double-clicks
            if (arcSessionState.summarizingArcEnd !== null) {
                return;
            }

            const loadingEl = overlayEl.querySelector('#rmr-arc-loading');
            const popupEl = overlayEl.querySelector('.rmr-arc-popup');

            try {
                // Validate the target message exists in chat array (not DOM - allows unrendered messages)
                const mesId = Number(arc.chapterEnd);
                const chat = getContext().chat;
                if (mesId < 0 || mesId >= chat.length) {
                    toastr.error(`Message ${mesId} not found. The chat may have changed.`, 'Arc Analyzer');
                    return;
                }

                // Track summarization state in session (persists even if popup closes)
                arcSessionState.summarizingArcEnd = arc.chapterEnd;

                // Show loading state (if popup is still open)
                if (loadingEl) loadingEl.classList.add('active');
                if (popupEl) popupEl.classList.add('loading');
                btn.textContent = 'Summarizing...';
                btn.disabled = true;

                // Call summarizeChapter directly with the profile override (pass ID directly)
                const options = {};
                if (settings.profile) {
                    options.profile = settings.profile;
                }
                const createdSummary = await summarizeChapter(mesId, options);
                if (!createdSummary) throw new Error('Chapter summarization did not produce a summary.');

                // Mark this arc as completed in session state (always do this)
                arcSessionState.completedArcEnds.add(arc.chapterEnd);

                // Get new position info for filtering
                const newFirstVisible = getCurrentChapterStartIndex();
                const newMostRecent = getMostRecentMessageId();

                // Filter out arcs that are now in negative range from session state
                arcSessionState.arcs = arcSessionState.arcs.filter(a => {
                    const count = a.chapterEnd - newFirstVisible + 1;
                    return count > 0;
                });

                // Update UI using the CURRENT overlay (may be different if user closed and reopened)
                const currentOverlay = arcSessionState.currentOverlay;
                if (currentOverlay && document.body.contains(currentOverlay)) {
                    // Update position info
                    const firstVisibleEl = currentOverlay.querySelector('#rmr-arc-first-visible');
                    const mostRecentEl = currentOverlay.querySelector('#rmr-arc-most-recent');
                    if (firstVisibleEl) firstVisibleEl.textContent = newFirstVisible;
                    if (mostRecentEl) mostRecentEl.textContent = newMostRecent;

                    // Update message counts and remove arcs that are now before the first visible message
                    currentOverlay.querySelectorAll('.rmr-arc-item').forEach(item => {
                        const arcEnd = parseInt(item.dataset.arcEnd, 10);
                        const newCount = arcEnd - newFirstVisible + 1;

                        // Remove arcs that are now before the first visible message
                        if (newCount <= 0) {
                            item.classList.add('fade-out');
                            setTimeout(() => item.remove(), 200);
                            return;
                        }

                        const countEl = item.querySelector('.rmr-arc-item-count');
                        if (countEl) {
                            countEl.textContent = newCount;
                        }
                    });

                    // Find and mark the completed arc item in the current overlay
                    const completedArcItem = currentOverlay.querySelector(`.rmr-arc-item[data-arc-end="${arc.chapterEnd}"]`);
                    if (completedArcItem) {
                        completedArcItem.classList.add('completed');
                        const completedBtn = completedArcItem.querySelector('.rmr-arc-item-btn');
                        if (completedBtn) {
                            completedBtn.textContent = '✓ Completed';
                            completedBtn.disabled = true;
                        }
                    }
                }

            } catch (err) {
                console.error('Arc apply error:', err);
                toastr.error('Failed to apply chapter end', 'Arc Analyzer');

                // Reset button state if popup is still open (use current overlay)
                const currentOverlay = arcSessionState.currentOverlay;
                if (currentOverlay && document.body.contains(currentOverlay)) {
                    const errorArcItem = currentOverlay.querySelector(`.rmr-arc-item[data-arc-end="${arc.chapterEnd}"]`);
                    if (errorArcItem) {
                        const errorBtn = errorArcItem.querySelector('.rmr-arc-item-btn');
                        if (errorBtn) {
                            errorBtn.textContent = 'Create Chapter Here';
                            errorBtn.disabled = false;
                        }
                    }
                }
            } finally {
                // Clear summarization state
                arcSessionState.summarizingArcEnd = null;

                // Hide loading state (use current overlay)
                const currentOverlay = arcSessionState.currentOverlay;
                if (currentOverlay && document.body.contains(currentOverlay)) {
                    const loadingEl = currentOverlay.querySelector('#rmr-arc-loading');
                    const popupEl = currentOverlay.querySelector('.rmr-arc-popup');
                    if (loadingEl) loadingEl.classList.remove('active');
                    if (popupEl) popupEl.classList.remove('loading');
                }
            }
        });

        arcListEl.appendChild(arcItem);
    }

    // Re-analyze button handler with smooth animation
    const reanalyzeBtn = overlayEl.querySelector('.rmr-arc-reanalyze-btn');
    reanalyzeBtn.addEventListener('click', async () => {
        const loadingEl = overlayEl.querySelector('#rmr-arc-loading');
        const popupEl = overlayEl.querySelector('.rmr-arc-popup');
        const loadingText = loadingEl.querySelector('span');

        // Prevent re-analyze during summarization
        if (arcSessionState.summarizingArcEnd !== null) {
            toastr.warning(translate('Please wait for current summarization to complete', 'rmr_arc_wait_summarization'), 'Arc Analyzer');
            return;
        }

        try {
            // Disable re-analyze button during operation
            reanalyzeBtn.disabled = true;

            // Show re-analyzing loading state
            loadingText.textContent = translate('Re-analyzing arcs...', 'rmr_arc_reanalyzing');
            loadingEl.classList.add('active');
            popupEl.classList.add('loading');

            // Fade out existing arc items
            const existingItems = arcListEl.querySelectorAll('.rmr-arc-item');
            existingItems.forEach(item => {
                item.classList.add('fade-out');
            });

            // Wait for fade-out animation
            await new Promise(resolve => setTimeout(resolve, 200));

            // Mark as internal generation
            isInternalGeneration = true;

            // Fetch new arcs from API
            const reanalyzeChatId = getContext().getCurrentChatId?.() || getContext().chatId || null;
            const { arcs: newArcs, profileId } = await fetchArcsFromAPI(arcSessionState.profileId || settings.arc_profile);
            const activeChatId = getContext().getCurrentChatId?.() || getContext().chatId || null;
            if (activeChatId !== reanalyzeChatId) return;

            // Get current position info
            const newFirstVisible = getCurrentChapterStartIndex();
            const newMostRecent = getMostRecentMessageId();

            // Filter arcs for valid range
            const filteredArcs = newArcs.filter(arc => {
                const messageCount = arc.chapterEnd - newFirstVisible + 1;
                return messageCount > 0;
            });

            // Update session state
            const context = getContext();
            arcSessionState.chatId = context.getCurrentChatId?.() || null;
            arcSessionState.arcs = filteredArcs;
            arcSessionState.completedArcEnds = new Set();
            arcSessionState.profileId = profileId;

            // Update position info in header
            const firstVisibleEl = overlayEl.querySelector('#rmr-arc-first-visible');
            const mostRecentEl = overlayEl.querySelector('#rmr-arc-most-recent');
            if (firstVisibleEl) firstVisibleEl.textContent = newFirstVisible;
            if (mostRecentEl) mostRecentEl.textContent = newMostRecent;

            // Clear existing arc list
            arcListEl.innerHTML = '';

            if (filteredArcs.length === 0) {
                // Show empty state
                const emptyEl = document.createElement('div');
                emptyEl.className = 'rmr-arc-empty fade-in';
                emptyEl.textContent = translate('No valid arcs found. Try adjusting your prompts.', 'rmr_arc_no_valid');
                arcListEl.appendChild(emptyEl);
            } else {
                // Rebuild arc items with staggered fade-in
                filteredArcs.forEach((arc, index) => {
                    const messageCount = arc.chapterEnd - newFirstVisible + 1;
                    const arcItem = document.createElement('div');
                    arcItem.className = 'rmr-arc-item fade-in';
                    arcItem.dataset.arcEnd = arc.chapterEnd;
                    arcItem.style.animationDelay = `${index * 50}ms`;
                    arcItem.innerHTML = `
                        <div class="rmr-arc-item-header">
                            <span class="rmr-arc-item-title">${_sanitize(arc.title)}</span>
                            <span class="rmr-arc-item-meta">
                                End @ <strong>${arc.chapterEnd}</strong>
                                (<span class="rmr-arc-item-count">${messageCount}</span> messages)
                            </span>
                        </div>
                        <div class="rmr-arc-item-summary">${_sanitize(arc.summary)}</div>
                        ${arc.justification ? `<div class="rmr-arc-item-justification"><i>${_sanitize(arc.justification)}</i></div>` : ''}
                        <button class="menu_button rmr-arc-item-btn">Create Chapter Here</button>
                    `;

                    // Button click handler (same logic as original, using currentOverlay for updates)
                    const btn = arcItem.querySelector('.rmr-arc-item-btn');
                    btn.addEventListener('click', async () => {
                        if (arcSessionState.summarizingArcEnd !== null) return;

                        const innerLoadingEl = overlayEl.querySelector('#rmr-arc-loading');
                        const innerPopupEl = overlayEl.querySelector('.rmr-arc-popup');
                        const innerLoadingText = innerLoadingEl?.querySelector('span');

                        try {
                            // Validate the target message exists in chat array (not DOM - allows unrendered messages)
                            const mesId = Number(arc.chapterEnd);
                            const chat = getContext().chat;
                            if (mesId < 0 || mesId >= chat.length) {
                                toastr.error(`Message ${mesId} not found.`, 'Arc Analyzer');
                                return;
                            }

                            arcSessionState.summarizingArcEnd = arc.chapterEnd;
                            if (innerLoadingText) innerLoadingText.textContent = 'Summarizing chapter...';
                            if (innerLoadingEl) innerLoadingEl.classList.add('active');
                            if (innerPopupEl) innerPopupEl.classList.add('loading');
                            btn.textContent = 'Summarizing...';
                            btn.disabled = true;

                            const options = {};
                            if (settings.profile) options.profile = settings.profile;
                            const createdSummary = await summarizeChapter(mesId, options);
                            if (!createdSummary) throw new Error('Chapter summarization did not produce a summary.');

                            arcSessionState.completedArcEnds.add(arc.chapterEnd);

                            const updatedFirstVisible = getCurrentChapterStartIndex();
                            const updatedMostRecent = getMostRecentMessageId();

                            arcSessionState.arcs = arcSessionState.arcs.filter(a => {
                                const count = a.chapterEnd - updatedFirstVisible + 1;
                                return count > 0;
                            });

                            // Use currentOverlay for updates (may be different if user closed/reopened)
                            const currentOverlay = arcSessionState.currentOverlay;
                            if (currentOverlay && document.body.contains(currentOverlay)) {
                                const fvEl = currentOverlay.querySelector('#rmr-arc-first-visible');
                                const mrEl = currentOverlay.querySelector('#rmr-arc-most-recent');
                                if (fvEl) fvEl.textContent = updatedFirstVisible;
                                if (mrEl) mrEl.textContent = updatedMostRecent;

                                currentOverlay.querySelectorAll('.rmr-arc-item').forEach(item => {
                                    const arcEnd = parseInt(item.dataset.arcEnd, 10);
                                    const newCount = arcEnd - updatedFirstVisible + 1;
                                    if (newCount <= 0) {
                                        item.classList.add('fade-out');
                                        setTimeout(() => item.remove(), 200);
                                        return;
                                    }
                                    const countEl = item.querySelector('.rmr-arc-item-count');
                                    if (countEl) countEl.textContent = newCount;
                                });

                                // Find and mark the completed arc in current overlay
                                const completedArcItem = currentOverlay.querySelector(`.rmr-arc-item[data-arc-end="${arc.chapterEnd}"]`);
                                if (completedArcItem) {
                                    completedArcItem.classList.add('completed');
                                    const completedBtn = completedArcItem.querySelector('.rmr-arc-item-btn');
                                    if (completedBtn) {
                                        completedBtn.textContent = '✓ Completed';
                                        completedBtn.disabled = true;
                                    }
                                }
                            }
                        } catch (err) {
                            console.error('Arc apply error:', err);
                            toastr.error('Failed to apply chapter end', 'Arc Analyzer');
                            const currentOverlay = arcSessionState.currentOverlay;
                            if (currentOverlay && document.body.contains(currentOverlay)) {
                                const errorArcItem = currentOverlay.querySelector(`.rmr-arc-item[data-arc-end="${arc.chapterEnd}"]`);
                                if (errorArcItem) {
                                    const errorBtn = errorArcItem.querySelector('.rmr-arc-item-btn');
                                    if (errorBtn) {
                                        errorBtn.textContent = 'Create Chapter Here';
                                        errorBtn.disabled = false;
                                    }
                                }
                            }
                        } finally {
                            arcSessionState.summarizingArcEnd = null;
                            const currentOverlay = arcSessionState.currentOverlay;
                            if (currentOverlay && document.body.contains(currentOverlay)) {
                                const el = currentOverlay.querySelector('#rmr-arc-loading');
                                const pel = currentOverlay.querySelector('.rmr-arc-popup');
                                if (el) el.classList.remove('active');
                                if (pel) pel.classList.remove('loading');
                            }
                        }
                    });

                    arcListEl.appendChild(arcItem);
                });
            }

            doneToast(translate('Arcs re-analyzed', 'rmr_arc_reanalyzed'));

        } catch (err) {
            console.error('Re-analyze error:', err);
            toastr.error(describeError(err), 'Arc Analyzer');
        } finally {
            isInternalGeneration = false;
            reanalyzeBtn.disabled = false;
            loadingText.textContent = 'Summarizing chapter...';
            loadingEl.classList.remove('active');
            popupEl.classList.remove('loading');
        }
    });

    // Helper to close and unregister overlay
    const closeOverlay = () => {
        if (arcSessionState.currentOverlay === overlayEl) arcSessionState.currentOverlay = null;
        document.removeEventListener('keydown', escHandler);
        overlayEl.remove();
    };

    // Close button handler
    overlayEl.querySelector('.rmr-arc-popup-close').addEventListener('click', closeOverlay);

    // Click outside to close
    overlayEl.addEventListener('click', (e) => {
        if (e.target === overlayEl) {
            closeOverlay();
        }
    });

    // ESC key to close
    const escHandler = (e) => {
        if (e.key === 'Escape') {
            closeOverlay();
        }
    };
    document.addEventListener('keydown', escHandler);

    // Register as current overlay and add to DOM
    if (arcSessionState.currentOverlay && arcSessionState.currentOverlay !== overlayEl) {
        arcSessionState.currentOverlay.remove();
    }
    arcSessionState.currentOverlay = overlayEl;
    document.body.appendChild(overlayEl);
}

export async function analyzeArcs(profileOverride = null, forceReanalyze = false) {
    const context = getContext();
    const currentChatId = context.getCurrentChatId?.() || context.chatId || null;

    if (arcAnalysisInProgress) {
        toastr.warning('Arc analysis is already running.', 'Timeline Memory');
        return;
    }

    if (!forceReanalyze
        && arcSessionState.chatId === currentChatId
        && arcSessionState.arcs.length > 0) {
        infoToast(translate('Resuming arc analyzer...', 'rmr_arc_resuming'));
        await showArcPopup(arcSessionState.arcs);
        return;
    }

    const profileId = profileOverride || settings.arc_profile;
    if (!profileId) {
        toastr.error('Select an Arc Analyzer profile first.', 'Timeline Memory');
        return;
    }

    isInternalGeneration = true;
    arcAnalysisInProgress = true;
    const requestId = ++arcAnalysisRequestId;

    try {
        infoToast('Analyzing arcs...');
        const result = await fetchArcsFromAPI(profileId);
        const activeChatId = context.getCurrentChatId?.() || context.chatId || null;
        if (requestId !== arcAnalysisRequestId || activeChatId !== currentChatId) return;

        arcSessionState.chatId = currentChatId;
        arcSessionState.arcs = result.arcs;
        arcSessionState.completedArcEnds = new Set();
        arcSessionState.profileId = result.profileId;

        await showArcPopup(result.arcs);
    } catch (error) {
        const message = describeError(error);
        console.error('Arc Analyzer failure:', error);
        toastr.error(message, 'Arc Analyzer');
    } finally {
        if (requestId === arcAnalysisRequestId) {
            isInternalGeneration = false;
            arcAnalysisInProgress = false;
        }
    }
}
