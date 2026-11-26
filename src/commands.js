import { extension_settings, getContext } from "../../../../extensions.js";
import { commonEnumProviders } from '../../../../slash-commands/SlashCommandCommonEnumsProvider.js';
import { enumTypes, SlashCommandEnumValue } from "../../../../slash-commands/SlashCommandEnumValue.js";
import {
    endChapter,
    queryChapter,
    queryChapters,
    loadTimelineData,
    removeChapterFromTimeline,
    migrateTimelineData,
    getChapterSummary,
    resummarizeChapter,
    getTimelineEntries,
} from "./memories.js";
import { settings } from "./settings.js";
import { toggleChapterHighlight } from "./messages.js";

const profilesProvider = () => {
    const profiles = extension_settings.connectionManager?.profiles;
    if (!profiles) return [new SlashCommandEnumValue('<None>')];
    return [
        new SlashCommandEnumValue('<None>'),
        ...profiles.map(profile => new SlashCommandEnumValue(profile.name, null, enumTypes.name)),
    ];
};

function getMesFromInput(value = '') {
    const input = String(value ?? '').trim();
    const mesId = input.length ? Number(input) : getContext().chat.length - 1;
    if (!Number.isInteger(mesId)) {
        toastr.error(`Invalid message ID: ${input} is not a number.`, 'Timeline Memory');
        return null;
    }
    return $(`.mes[mesid="${mesId}"]`);
}

function profileIdFromName(profileName) {
    const profiles = extension_settings.connectionManager?.profiles;
    if (!profiles) return '';
    return profiles.find(profile => profile.name === profileName)?.id || '';
}

function shouldRegisterTimelineTools() {
    return Boolean(settings?.tools_enabled);
}

function registerChapterQueryTools() {
    const context = getContext();
    if (!context.ToolManager) return;

    context.ToolManager.unregisterFunctionTool('query_timeline_chapter');
    context.ToolManager.unregisterFunctionTool('query_timeline_chapters');
    if (!shouldRegisterTimelineTools()) return;

    context.ToolManager.registerFunctionTool({
        name: 'query_timeline_chapter',
        displayName: 'Query Timeline Chapter',
        description: 'Use when exact dialogue, actions, reactions, or scene details from one specific timeline chapter are missing, ambiguous, or insufficiently preserved in compressed narrative context or chapter summaries. The Chapter Query model examines the original uncompressed messages, including hidden messages, and answers your question. Ask for verbatim quotations when exact wording matters. Do not guess chapter numbers.',
        stealth: false,
        parameters: {
            type: 'object',
            properties: {
                chapterNumber: {
                    type: 'integer',
                    description: 'The chapter number to query (1-based index)',
                    minimum: 1,
                },
                query: {
                    type: 'string',
                    description: 'A focused question about the original chapter messages. Request verbatim source quotations if exact wording matters.',
                },
            },
            required: ['chapterNumber', 'query'],
        },
        action: async ({ chapterNumber, query }) => {
            loadTimelineData();
            return queryChapter(chapterNumber, query);
        },
        shouldRegister: shouldRegisterTimelineTools,
        formatMessage: ({ chapterNumber, query }) => `Querying chapter ${chapterNumber} with: "${query}"`,
    });

    const chapterLimit = settings.query_chapter_limit || 0;
    const limitDescription = chapterLimit > 0
        ? ` Limited to a maximum of ${chapterLimit} chapters per query.`
        : '';

    context.ToolManager.registerFunctionTool({
        name: 'query_timeline_chapters',
        displayName: 'Query Timeline Chapters',
        description: `Use when reconstructing an extended event, conversation, sequence of actions, or development spanning multiple timeline chapters that compressed narrative context or summaries cannot adequately resolve. The Chapter Query model examines the original uncompressed messages, including hidden messages, and answers your question. Request only the smallest relevant contiguous range. Ask for verbatim quotations when exact wording matters. Do not guess chapter numbers.${limitDescription}`,
        stealth: false,
        parameters: {
            type: 'object',
            properties: {
                startChapter: {
                    type: 'integer',
                    description: 'The starting chapter number (1-based index, inclusive)',
                    minimum: 1,
                },
                endChapter: {
                    type: 'integer',
                    description: 'The ending chapter number (1-based index, inclusive)',
                    minimum: 1,
                },
                query: {
                    type: 'string',
                    description: 'A focused question spanning the selected chapters. Request verbatim source quotations if exact wording matters.',
                },
            },
            required: ['startChapter', 'endChapter', 'query'],
        },
        action: async ({ startChapter, endChapter, query }) => {
            const limit = settings.query_chapter_limit || 0;
            const chapterCount = endChapter - startChapter + 1;
            if (limit > 0 && chapterCount > limit) {
                return `Error: Cannot query more than ${limit} chapters at once. Requested ${chapterCount} chapters (${startChapter}-${endChapter}). Please narrow the range.`;
            }
            loadTimelineData();
            return queryChapters(startChapter, endChapter, query);
        },
        shouldRegister: shouldRegisterTimelineTools,
        formatMessage: ({ startChapter, endChapter, query }) => {
            const range = startChapter === endChapter
                ? `chapter ${startChapter}`
                : `chapters ${startChapter}-${endChapter}`;
            return `Querying ${range} with: "${query}"`;
        },
    });
}

export function loadSlashCommands() {
    const context = getContext();
    const parser = context.SlashCommandParser;
    const command = context.SlashCommand;
    const commandArg = context.SlashCommandArgument;
    const namedArg = context.SlashCommandNamedArgument;
    const argTypes = context.ARGUMENT_TYPE;

    registerChapterQueryTools();

    parser.addCommandObject(command.fromProps({
        name: 'arc-analyze',
        callback: async (args) => {
            const { analyzeArcs } = await import('./memories.js');
            const profile = args.profile !== undefined ? profileIdFromName(args.profile) : undefined;
            await analyzeArcs(profile);
            return '';
        },
        namedArgumentList: [
            namedArg.fromProps({
                name: 'profile',
                description: 'Name of a connection profile to override the analyzer profile',
                enumProvider: profilesProvider,
                isRequired: false,
            }),
        ],
        helpString: 'Analyze the chat history to propose chapter endpoints and show them in a popup.',
    }));

    parser.addCommandObject(command.fromProps({
        name: 'chapter-end',
        callback: (args, value) => {
            const message = getMesFromInput(value);
            if (!message?.length) return '';
            if (args.profile !== undefined) args.profile = profileIdFromName(args.profile);
            endChapter(message, args);
            return '';
        },
        unnamedArgumentList: [
            commandArg.fromProps({
                description: 'Message index (starts with 0)',
                typeList: [argTypes.NUMBER],
                isRequired: false,
                enumProvider: commonEnumProviders.messages(),
            }),
        ],
        namedArgumentList: [
            namedArg.fromProps({
                name: 'profile',
                description: 'Name of a connection profile to override the current one',
                enumProvider: profilesProvider,
                isRequired: false,
            }),
            namedArg.fromProps({
                name: 'quiet',
                description: 'Suppress toast notifications',
                typeList: [argTypes.BOOLEAN],
                isRequired: false,
            }),
        ],
        helpString: 'Marks a message as a chapter endpoint and summarizes everything since the previous endpoint.',
    }));

    parser.addCommandObject(command.fromProps({
        name: 'timeline-undo',
        callback: (_args, value) => {
            const message = getMesFromInput(value);
            if (!message?.length) return '';
            const mesId = Number(message.attr('mesid'));
            const chat = getContext().chat;
            if (!chat[mesId]?.extra?.rmr_chapter) {
                toastr.warning('This message is not marked as a chapter end.', 'Timeline Memory');
                return '';
            }

            const removed = removeChapterFromTimeline(mesId);
            chat[mesId].extra.rmr_chapter = false;
            getContext().saveChat();

            const button = $(`.mes[mesid="${mesId}"] .rmr-button.rmr-chapter-point`);
            if (button.length) toggleChapterHighlight(button, mesId);
            if (removed) toastr.success('Chapter removed from timeline.', 'Timeline Memory');
            return '';
        },
        unnamedArgumentList: [
            commandArg.fromProps({
                description: 'Message index of the chapter end to undo (starts with 0)',
                typeList: [argTypes.NUMBER],
                isRequired: false,
                enumProvider: commonEnumProviders.messages(),
            }),
        ],
        helpString: 'Removes a chapter endpoint and its timeline entry. Defaults to the most recent message.',
    }));

    parser.addCommandObject(command.fromProps({
        name: 'timeline-remove',
        aliases: ['chapter-remove', 'remove-chapter'],
        callback: (args, value) => {
            loadTimelineData();
            const timeline = getTimelineEntries();
            const input = args.chapter ?? value;
            const chapterNumber = Number.parseInt(input);

            if (!timeline.length) {
                toastr.warning('No chapters in the timeline to remove.', 'Timeline Memory');
                return '';
            }
            if (!Number.isInteger(chapterNumber) || chapterNumber < 1 || chapterNumber > timeline.length) {
                toastr.error(`Enter a chapter number from 1-${timeline.length}.`, 'Timeline Memory');
                return '';
            }

            const chapter = timeline[chapterNumber - 1];
            if (!removeChapterFromTimeline(chapter.endMsgId)) {
                toastr.error('Failed to remove the chapter.', 'Timeline Memory');
                return '';
            }

            const chat = getContext().chat;
            if (chat?.[chapter.endMsgId]?.extra?.rmr_chapter) {
                chat[chapter.endMsgId].extra.rmr_chapter = false;
                getContext().saveChat();
            }

            const button = $(`.mes[mesid="${chapter.endMsgId}"] .rmr-button.rmr-chapter-point`);
            if (button.length) toggleChapterHighlight(button, chapter.endMsgId);
            toastr.success(`Chapter ${chapterNumber} removed from the timeline.`, 'Timeline Memory');
            return `Removed chapter ${chapterNumber}`;
        },
        unnamedArgumentList: [
            commandArg.fromProps({
                description: 'Chapter number to remove (1-based)',
                typeList: [argTypes.NUMBER],
                isRequired: false,
            }),
        ],
        namedArgumentList: [
            namedArg.fromProps({
                name: 'chapter',
                description: 'Chapter number to remove (1-based)',
                typeList: [argTypes.NUMBER],
                isRequired: false,
            }),
        ],
        helpString: 'Removes a chapter entry from the timeline by number.',
    }));

    parser.addCommandObject(command.fromProps({
        name: 'timeline-migrate',
        callback: () => {
            loadTimelineData();
            const result = migrateTimelineData();
            if (result.convertedFromPlaintext) {
                toastr.success(`Converted ${result.migrated} plaintext chapter entries.`, 'Timeline Memory');
            } else if (result.hadTimestamps) {
                toastr.success(`Updated ${result.migrated} legacy chapter entries.`, 'Timeline Memory');
            } else {
                toastr.info('No supported timeline migration was needed.', 'Timeline Memory');
            }
            return `Migrated ${result.migrated} entries`;
        },
        helpString: 'Converts supported legacy plaintext chapter lists and removes obsolete timestamps.',
    }));

    parser.addCommandObject(command.fromProps({
        name: 'chapter-summary',
        callback: (_args, value) => {
            loadTimelineData();
            const chapterNumber = Number.parseInt(value);
            const summary = Number.isInteger(chapterNumber) ? getChapterSummary(chapterNumber) : '';
            if (!summary) {
                toastr.error('Chapter not found.', 'Timeline Memory');
                return '';
            }
            return summary;
        },
        unnamedArgumentList: [
            commandArg.fromProps({
                description: 'Chapter number (1-based)',
                typeList: [argTypes.NUMBER],
                isRequired: true,
            }),
        ],
        helpString: 'Returns the stored summary for a chapter.',
    }));

    parser.addCommandObject(command.fromProps({
        name: 'resummarize',
        callback: async (args) => {
            const chapterNumber = Number.parseInt(args.chapter);
            if (!Number.isInteger(chapterNumber)) {
                toastr.error('Chapter number is required.', 'Timeline Memory');
                return '';
            }
            if (args.profile !== undefined) args.profile = profileIdFromName(args.profile);
            loadTimelineData();
            return resummarizeChapter(chapterNumber, args);
        },
        namedArgumentList: [
            namedArg.fromProps({
                name: 'chapter',
                description: 'Chapter number to re-summarize (1-based)',
                typeList: [argTypes.NUMBER],
                isRequired: true,
            }),
            namedArg.fromProps({
                name: 'profile',
                description: 'Name of a connection profile to override the current one',
                enumProvider: profilesProvider,
                isRequired: false,
            }),
            namedArg.fromProps({
                name: 'quiet',
                description: 'Suppress toast notifications',
                typeList: [argTypes.BOOLEAN],
                isRequired: false,
            }),
        ],
        helpString: 'Regenerates an existing chapter summary without moving its endpoint.',
    }));
}

export function updateToolRegistration() {
    const context = getContext();
    if (!context.ToolManager || !settings) return;
    if (shouldRegisterTimelineTools()) {
        registerChapterQueryTools();
    } else {
        context.ToolManager.unregisterFunctionTool('query_timeline_chapter');
        context.ToolManager.unregisterFunctionTool('query_timeline_chapters');
    }
}
