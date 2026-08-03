import { eventSource, event_types } from "../../../../script.js";
import { loadSlashCommands, updateToolRegistration } from "./src/commands.js";
import { addMessageButtons, resetMessageButtons } from "./src/messages.js";
import { loadSettings, renderSummariesList } from "./src/settings.js";
import { initTimelineMacro, loadTimelineData, updateTimelineInjection, resetArcSessionState } from "./src/memories.js";
import { loadUITranslations } from "./src/locales.js";

export const extension_name = 'timeline-memory';

const extensionBasePath = new URL('.', import.meta.url).pathname.replace(/\/$/, '');

export const extension_path = extensionBasePath.replace(/^\//, '');

export function getExtensionAssetPath(relativePath = '') {
    const sanitized = relativePath.replace(/^\/+/, '');
    return sanitized ? `${extensionBasePath}/${sanitized}` : extensionBasePath;
}

export let STVersion;

function onMessageRendered(mesId) {
    const message = $(`.mes[mesid="${mesId}"]`);
    addMessageButtons(message);
}

function checkVersion(versionInfo) {
    const version = versionInfo.pkgVersion.split('.').map(Number);
    return version[1] >= 13;
}

jQuery(() => {
    eventSource.on(event_types.APP_READY, async () => {
        const response = await fetch('/version');
        STVersion = await response.json();

        if (!checkVersion(STVersion)) {
            toastr.error('SillyTavern version is incompatible! Please update to the latest release.', 'Timeline Memory');
            throw new Error('Timeline Memory: SillyTavern version is incompatible! Please update to the latest release.');
        }

        await loadUITranslations();
        loadSettings();
        loadTimelineData();
        initTimelineMacro();
        loadSlashCommands();
        resetMessageButtons();
        updateTimelineInjection();
    });

    eventSource.on(event_types.USER_MESSAGE_RENDERED, onMessageRendered);
    eventSource.on(event_types.CHARACTER_MESSAGE_RENDERED, onMessageRendered);
    eventSource.on(event_types.CHAT_CHANGED, (chatId) => {
        if (!chatId) return;
        resetArcSessionState();
        loadTimelineData();
        resetMessageButtons();
        renderSummariesList();
    });
    eventSource.on(event_types.MORE_MESSAGES_LOADED, resetMessageButtons);
    eventSource.on(event_types.EXTENSION_SETTINGS_LOADED, () => {
        if (STVersion) updateToolRegistration();
    });
});
