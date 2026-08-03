import { loadTutorialTranslations, getTutorialText } from './locales.js';

const TUTORIAL_VERSION = 4;
const STORAGE_KEY = 'timeline-memory-tutorial-completed';

// Tutorial step definitions with translation keys and English defaults
const tutorialSteps = [
    {
        id: 'welcome',
        titleKey: 'tutorial_welcome_title',
        titleDefault: 'Welcome to Timeline Memory',
        contentKey: 'tutorial_welcome_content',
        contentDefault: `Timeline Memory turns long chats into chapter summaries that can be reviewed, queried, and injected back into the roleplay when needed.

This build is intentionally focused on that core workflow. The tutorial covers only features that are actually present and functional.

<i>Tip:</i> You can drag this popup on desktop. The mobile layout remains fully navigable and scrollable.`
    },
    {
        id: 'connection-profiles',
        titleKey: 'tutorial_connection_profiles_title',
        titleDefault: 'Connection Profiles',
        contentKey: 'tutorial_connection_profiles_content',
        contentDefault: `Timeline Memory uses <b>Connection Profiles</b> from SillyTavern's Connection Manager for its model calls.

<b>Recommended setup:</b>
• <b>Summarization:</b> Use the model you trust most to preserve continuity.
• <b>Chapter Query:</b> A capable but less expensive model is usually sufficient.
• <b>Arc Analyzer:</b> A fast model can identify useful chapter boundaries.

Create profiles from SillyTavern's API Connections panel, then select them here.`,
        highlight: '#rmr_profile'
    },
    {
        id: 'manual-chapter',
        titleKey: 'tutorial_manual_chapter_title',
        titleDefault: 'Create Chapters Manually',
        contentKey: 'tutorial_manual_chapter_content',
        contentDefault: `Enable <b>End Chapter</b> to add a stop button to chat messages.

When you click the button on a message, Timeline Memory summarizes everything from the previous chapter endpoint—or the beginning of the chat—through that message. The endpoint and summary are then stored in the current chat's timeline.

Clicking an existing chapter marker removes that endpoint and its timeline entry.`,
        highlight: '#rmr_chapter_button'
    },
    {
        id: 'arc-analyzer',
        titleKey: 'tutorial_arc_analyzer_title',
        titleDefault: 'Arc Analyzer',
        contentKey: 'tutorial_arc_analyzer_content',
        contentDefault: `<b>Arc Analyzer</b> scans the current chat and suggests natural chapter endpoints based on completed story beats.

1. Select an Arc Analyzer profile.
2. Click <i>Analyze Arcs</i>.
3. Review the suggested boundaries.
4. Create a chapter at any suggestion you approve.

The analyzer proposes endpoints; normal chapter summarization still performs the actual save.`,
        highlight: '#rmr_run_arc_analyzer'
    },
    {
        id: 'summaries',
        titleKey: 'tutorial_summaries_title',
        titleDefault: 'Review and Repair Summaries',
        contentKey: 'tutorial_summaries_content',
        contentDefault: `Stored chapter summaries appear here with their message ranges.

You can:
• edit a summary manually
• open the larger editor
• re-summarize a chapter
• remove the latest chapter

Reviewing summaries matters. These are the compact records the extension later supplies to the model, so correcting a bad name or missing development prevents that error from becoming long-term continuity.`,
        highlight: '#rmr_summaries_container'
    },
    {
        id: 'chapter-query',
        titleKey: 'tutorial_chapter_query_title',
        titleDefault: 'Direct Chapter Recall',
        contentKey: 'tutorial_chapter_query_content',
        contentDefault: `When function tools are enabled, the main model can call:

• <code>query_timeline_chapter</code> for one chapter
• <code>query_timeline_chapters</code> for a contiguous chapter range

A query receives the selected chapter's original messages and stored summary, allowing the model to recover details that were too specific to include in the compact timeline.

<b>Max Chapters per Query</b> prevents a single tool call from loading an excessive range. Set it to 0 only when you deliberately want no limit.`,
        highlight: '#rmr_query_chapter_limit'
    },
    {
        id: 'inject-at-depth',
        titleKey: 'tutorial_inject_at_depth_title',
        titleDefault: 'Timeline Injection',
        contentKey: 'tutorial_inject_at_depth_content',
        contentDefault: `<b>Enable Timeline Injection</b> automatically places the timeline packet into the main generation context.

You can choose its depth, role, and prompt template. The default template uses the chapter timeline and current message boundaries without requiring you to edit your main system prompt.

Advanced users can instead place Timeline Memory macros manually wherever they prefer.`,
        highlight: '#rmr_inject_enabled'
    },
    {
        id: 'macros',
        titleKey: 'tutorial_macros_title',
        titleDefault: 'Available Macros',
        contentKey: 'tutorial_macros_content',
        contentDefault: `Timeline Memory provides these macros:

• <code>{{timeline}}</code> — structured chapter timeline
• <code>{{chapter}}</code> — full contents of stored chapters
• <code>{{chapterSummary}}</code> — chapter summaries with headings
• <code>{{chapterHistory}}</code> — currently visible chat history
• <code>{{lastMessageId}}</code> — final message index
• <code>{{firstIncludedMessageId}}</code> — first message after the latest chapter endpoint

Full-history macros can be very large. Use them deliberately.`
    },
    {
        id: 'presets',
        titleKey: 'tutorial_presets_title',
        titleDefault: 'Prompts, Presets, and Backups',
        contentKey: 'tutorial_presets_content',
        contentDefault: `Summarization, Chapter Query, and Arc Analyzer each have independent prompts and presets.

You can save, update, delete, import, or export individual presets. <b>Export All</b> creates a backup containing the extension's supported settings and all saved presets in these three categories.

This makes it easier to experiment without losing a working configuration.`,
        highlight: '#rmr_summarize_preset'
    },
    {
        id: 'commands-reference',
        titleKey: 'tutorial_commands_reference_title',
        titleDefault: 'Command Reference',
        contentKey: 'tutorial_commands_reference_content',
        contentDefault: `<b>Chapter management:</b>
• <code>/chapter-end</code>
• <code>/timeline-undo</code>
• <code>/timeline-remove chapter=N</code>
• <code>/timeline-migrate</code>

<b>Review:</b>
• <code>/chapter-summary N</code>
• <code>/resummarize chapter=N</code>

<b>Analysis:</b>
• <code>/arc-analyze</code>

Exact historical recall is handled through the two chapter-query function tools rather than retrieval slash commands.`
    },
    {
        id: 'complete',
        titleKey: 'tutorial_complete_title',
        titleDefault: 'Ready to Use',
        contentKey: 'tutorial_complete_content',
        contentDefault: `The basic workflow is simple:

1. Select model profiles.
2. Create chapter endpoints manually or with Arc Analyzer.
3. Review the generated summaries.
4. Enable timeline injection or place the macros manually.
5. Let the main model query original chapters when it needs exact details.

You can restart this tutorial at any time from the extension panel.`
    }
];

let currentStep = 0;
let isActive = false;
let tutorialPopup = null;
let tutorialBackdrop = null;
let isDragging = false;
let dragOffset = { x: 0, y: 0 };
let isMobile = false;

// Get translated text for a step
function getStepTitle(step) {
    return getTutorialText(step.titleKey, step.titleDefault);
}

function getStepContent(step) {
    return getTutorialText(step.contentKey, step.contentDefault);
}

// Get translated button text
function getButtonText(key, fallback) {
    return getTutorialText(key, fallback);
}

// Check if we're on mobile
function checkMobile() {
    // Check screen width and also verify it's likely a mobile device
    const isNarrowScreen = window.innerWidth <= 768;
    const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    // Only use mobile layout if both narrow AND touch, or if very narrow
    return (isNarrowScreen && isTouchDevice) || window.innerWidth <= 500;
}

// Handle window resize/orientation change
function onResize() {
    if (!isActive || !tutorialPopup) return;

    const wasMobile = isMobile;
    isMobile = checkMobile();

    // If mode changed, recreate the popup
    if (wasMobile !== isMobile) {
        removePopup();
        createPopup();
        showStep(currentStep);
    }
}

// Start the tutorial
export async function startTutorial(fromStep = 0) {
    if (isActive) return;

    // Load translations before starting
    await loadTutorialTranslations();

    isMobile = checkMobile();
    currentStep = fromStep;
    isActive = true;

    // Listen for orientation/resize changes
    window.addEventListener('resize', onResize);

    createPopup();
    showStep(currentStep);
}

// End the tutorial
export function endTutorial(completed = true) {
    if (!isActive) return;

    isActive = false;

    // Remove resize listener
    window.removeEventListener('resize', onResize);

    if (completed) {
        markTutorialCompleted();
    }

    removePopup();
    removeHighlight();
}

// Create the draggable popup
function createPopup() {
    if (tutorialPopup) return;

    const backText = getButtonText('tutorial_btn_back', 'Back');
    const nextText = getButtonText('tutorial_btn_next', 'Next');

    tutorialPopup = document.createElement('div');
    tutorialPopup.id = 'rmr-tutorial-popup';

    if (isMobile) {
        tutorialPopup.classList.add('rmr-tutorial-mobile');
        tutorialPopup.innerHTML = `
            <div class="rmr-tutorial-mobile-header">
                <span class="rmr-tutorial-step-indicator"></span>
                <span class="rmr-tutorial-title"></span>
                <button class="rmr-tutorial-close" title="Close tutorial">
                    <i class="fa-solid fa-xmark"></i>
                </button>
            </div>
            <div class="rmr-tutorial-mobile-content">
                <div class="rmr-tutorial-body"></div>
                <div class="rmr-tutorial-mobile-nav">
                    <button class="rmr-tutorial-btn rmr-tutorial-prev menu_button">
                        <i class="fa-solid fa-chevron-left"></i>
                    </button>
                    <button class="rmr-tutorial-btn rmr-tutorial-next menu_button">
                        <i class="fa-solid fa-chevron-right"></i>
                    </button>
                </div>
            </div>
            <div class="rmr-tutorial-mobile-pointer"></div>
        `;
    } else {
        tutorialPopup.innerHTML = `
            <div class="rmr-tutorial-header" id="rmr-tutorial-drag-handle">
                <span class="rmr-tutorial-title"></span>
                <span class="rmr-tutorial-step-indicator"></span>
                <button class="rmr-tutorial-close" title="Close tutorial">
                    <i class="fa-solid fa-xmark"></i>
                </button>
            </div>
            <div class="rmr-tutorial-body"></div>
            <div class="rmr-tutorial-footer">
                <button class="rmr-tutorial-btn rmr-tutorial-prev menu_button">
                    <i class="fa-solid fa-arrow-left"></i> ${backText}
                </button>
                <button class="rmr-tutorial-btn rmr-tutorial-next menu_button">
                    ${nextText} <i class="fa-solid fa-arrow-right"></i>
                </button>
            </div>
        `;
    }

    document.body.appendChild(tutorialPopup);

    // Create backdrop for mobile
    if (isMobile && !tutorialBackdrop) {
        tutorialBackdrop = document.createElement('div');
        tutorialBackdrop.id = 'rmr-tutorial-backdrop';
        document.body.appendChild(tutorialBackdrop);

        // Clicking backdrop collapses the sheet
        tutorialBackdrop.addEventListener('click', () => {
            if (isBottomSheetExpanded) {
                collapseBottomSheet();
            }
        });

        // Show backdrop with slight delay for animation
        requestAnimationFrame(() => {
            tutorialBackdrop.classList.add('active');
        });
    }

    // Position based on mode
    if (isMobile) {
        // For mobile, position dynamically based on highlighted element
        // Use absolute positioning since fixed is broken in SillyTavern mobile
        const positionMobilePopup = (highlightedElement = null) => {
            if (!tutorialPopup) return;

            const viewportHeight = window.innerHeight;
            const margin = 10;
            let positionAtTop = true; // Default to top

            if (highlightedElement) {
                const rect = highlightedElement.getBoundingClientRect();
                const elementCenterY = rect.top + rect.height / 2;
                // If highlighted element is in top half, put tutorial at bottom
                positionAtTop = elementCenterY > viewportHeight / 2;
            }

            // Calculate absolute position
            const scrollY = window.scrollY || window.pageYOffset;
            const topValue = positionAtTop ? (scrollY + margin) : (scrollY + viewportHeight - tutorialPopup.offsetHeight - margin);

            tutorialPopup.style.cssText = `
                position: absolute !important;
                left: ${margin}px !important;
                right: ${margin}px !important;
                top: ${Math.max(scrollY, topValue)}px !important;
                width: calc(100% - ${margin * 2}px) !important;
                max-height: 45vh !important;
                z-index: 99999 !important;
                display: flex !important;
                flex-direction: column !important;
                background: var(--SmartThemeBlurTintColor, #1e1e2e) !important;
                border: 1px solid var(--SmartThemeBorderColor, #555) !important;
                border-radius: 12px !important;
                opacity: 1 !important;
                visibility: visible !important;
                overflow: hidden !important;
                box-shadow: 0 4px 20px rgba(0, 0, 0, 0.5) !important;
            `;

            // Update pointer position
            const pointer = tutorialPopup.querySelector('.rmr-tutorial-mobile-pointer');
            if (pointer) {
                pointer.className = `rmr-tutorial-mobile-pointer ${positionAtTop ? 'pointer-bottom' : 'pointer-top'}`;
            }

            // Toggle class for styling differences
            tutorialPopup.classList.toggle('position-top', positionAtTop);
            tutorialPopup.classList.toggle('position-bottom', !positionAtTop);
        };

        // Initial positioning (no highlight)
        positionMobilePopup();

        // Reposition after content renders to get correct height
        requestAnimationFrame(() => positionMobilePopup());

        // Store the function and current highlight for later use
        tutorialPopup._positionFunc = positionMobilePopup;
        tutorialPopup._currentHighlight = null;

        // Keep position updated on scroll
        const onScroll = () => positionMobilePopup(tutorialPopup._currentHighlight);
        window.addEventListener('scroll', onScroll, { passive: true });
        tutorialPopup._scrollHandler = onScroll;
    } else {
        tutorialPopup.style.right = '20px';
        tutorialPopup.style.bottom = '20px';
    }

    // Event listeners - stop propagation to prevent clicks from affecting background
    tutorialPopup.querySelector('.rmr-tutorial-close').addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        endTutorial(false);
    });

    const prevBtn = tutorialPopup.querySelector('.rmr-tutorial-prev');
    const nextBtn = tutorialPopup.querySelector('.rmr-tutorial-next');

    prevBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (currentStep > 0) {
            showStep(currentStep - 1);
        }
    });

    nextBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (currentStep < tutorialSteps.length - 1) {
            showStep(currentStep + 1);
        } else {
            endTutorial(true);
        }
    });

    // Prevent any clicks on the popup from bubbling to the document
    tutorialPopup.addEventListener('click', (e) => {
        e.stopPropagation();
    });

    tutorialPopup.addEventListener('mousedown', (e) => {
        e.stopPropagation();
    });

    tutorialPopup.addEventListener('touchstart', (e) => {
        e.stopPropagation();
    }, { passive: true });

    // Desktop: dragging functionality
    if (!isMobile) {
        const dragHandle = tutorialPopup.querySelector('#rmr-tutorial-drag-handle');
        if (dragHandle) {
            dragHandle.addEventListener('mousedown', (e) => {
                if (e.target.closest('.rmr-tutorial-close')) return;

                isDragging = true;
                const rect = tutorialPopup.getBoundingClientRect();

                // Switch from right/bottom positioning to left/top for dragging
                tutorialPopup.style.left = rect.left + 'px';
                tutorialPopup.style.top = rect.top + 'px';
                tutorialPopup.style.right = 'auto';
                tutorialPopup.style.bottom = 'auto';

                dragOffset.x = e.clientX - rect.left;
                dragOffset.y = e.clientY - rect.top;

                document.addEventListener('mousemove', onDrag);
                document.addEventListener('mouseup', onDragEnd);
            });
        }
    }
}

function onDrag(e) {
    if (!isDragging || !tutorialPopup) return;

    const x = Math.max(0, Math.min(e.clientX - dragOffset.x, window.innerWidth - tutorialPopup.offsetWidth));
    const y = Math.max(0, Math.min(e.clientY - dragOffset.y, window.innerHeight - tutorialPopup.offsetHeight));

    tutorialPopup.style.left = x + 'px';
    tutorialPopup.style.top = y + 'px';
}

function onDragEnd() {
    isDragging = false;
    document.removeEventListener('mousemove', onDrag);
    document.removeEventListener('mouseup', onDragEnd);
}

// Remove popup
function removePopup() {
    if (tutorialBackdrop) {
        tutorialBackdrop.remove();
        tutorialBackdrop = null;
    }
    if (tutorialPopup) {
        // Clean up scroll handler
        if (tutorialPopup._scrollHandler) {
            window.removeEventListener('scroll', tutorialPopup._scrollHandler);
        }
        tutorialPopup.remove();
        tutorialPopup = null;
    }
}

// Show a specific step
function showStep(stepIndex) {
    currentStep = stepIndex;
    const step = tutorialSteps[stepIndex];

    if (!tutorialPopup) return;

    // Update content with translations
    tutorialPopup.querySelector('.rmr-tutorial-title').textContent = getStepTitle(step);
    tutorialPopup.querySelector('.rmr-tutorial-step-indicator').textContent =
        `${stepIndex + 1}/${tutorialSteps.length}`;
    tutorialPopup.querySelector('.rmr-tutorial-body').innerHTML = getStepContent(step);

    // Update buttons
    const prevBtn = tutorialPopup.querySelector('.rmr-tutorial-prev');
    const nextBtn = tutorialPopup.querySelector('.rmr-tutorial-next');

    prevBtn.style.visibility = stepIndex === 0 ? 'hidden' : 'visible';

    if (isMobile) {
        // Mobile: icon-only buttons
        if (stepIndex === tutorialSteps.length - 1) {
            nextBtn.innerHTML = `<i class="fa-solid fa-check"></i>`;
        } else {
            nextBtn.innerHTML = `<i class="fa-solid fa-chevron-right"></i>`;
        }
    } else {
        // Desktop: text + icon buttons
        if (stepIndex === tutorialSteps.length - 1) {
            const finishText = getButtonText('tutorial_btn_finish', 'Finish');
            nextBtn.innerHTML = `${finishText} <i class="fa-solid fa-check"></i>`;
        } else {
            const nextText = getButtonText('tutorial_btn_next', 'Next');
            nextBtn.innerHTML = `${nextText} <i class="fa-solid fa-arrow-right"></i>`;
        }
    }

    // Handle highlighting
    removeHighlight();

    if (step.highlight) {
        const element = document.querySelector(step.highlight);
        if (element) {
            highlightElement(element);

            if (isMobile) {
                // Store the highlight reference and reposition
                if (tutorialPopup) {
                    tutorialPopup._currentHighlight = element;
                    if (tutorialPopup._positionFunc) {
                        tutorialPopup._positionFunc(element);
                    }
                }

                // Scroll element into view after a short delay to let positioning settle
                setTimeout(() => {
                    if (!tutorialPopup) return;

                    // Find the scrollable parent container (SillyTavern uses specific containers)
                    const findScrollableParent = (el) => {
                        let parent = el.parentElement;
                        while (parent) {
                            const style = window.getComputedStyle(parent);
                            const overflowY = style.overflowY;
                            const isScrollable = (overflowY === 'auto' || overflowY === 'scroll') &&
                                                  parent.scrollHeight > parent.clientHeight;
                            if (isScrollable) {
                                return parent;
                            }
                            parent = parent.parentElement;
                        }
                        return null;
                    };

                    const scrollContainer = findScrollableParent(element);

                    if (scrollContainer) {
                        // Scroll within the container
                        const containerRect = scrollContainer.getBoundingClientRect();
                        const elementRect = element.getBoundingClientRect();
                        const tutorialHeight = tutorialPopup.offsetHeight || 200;
                        const padding = 20;
                        const tutorialAtTop = tutorialPopup.classList.contains('position-top');

                        // Calculate offset within container
                        const elementOffsetInContainer = elementRect.top - containerRect.top + scrollContainer.scrollTop;

                        // Calculate target scroll position
                        let targetScroll;
                        if (tutorialAtTop) {
                            // Tutorial at top - scroll element to be visible below tutorial area
                            targetScroll = elementOffsetInContainer - tutorialHeight - padding;
                        } else {
                            // Tutorial at bottom - scroll element to upper portion
                            targetScroll = elementOffsetInContainer - padding;
                        }

                        scrollContainer.scrollTo({
                            top: Math.max(0, targetScroll),
                            behavior: 'smooth'
                        });
                    } else {
                        // Fallback to scrollIntoView
                        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }
                }, 100);
            } else {
                // Desktop: center the element
                element.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        }
    } else {
        // No highlight - reposition to default (top)
        if (isMobile && tutorialPopup) {
            tutorialPopup._currentHighlight = null;
            if (tutorialPopup._positionFunc) {
                tutorialPopup._positionFunc(null);
            }
        }
    }
}

// Highlight an element
function highlightElement(element) {
    element.classList.add('rmr-tutorial-highlighted');
}

// Remove highlight
function removeHighlight() {
    document.querySelectorAll('.rmr-tutorial-highlighted').forEach(el => {
        el.classList.remove('rmr-tutorial-highlighted');
    });
}

// Mark tutorial as completed
function markTutorialCompleted() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: TUTORIAL_VERSION,
        completedAt: new Date().toISOString()
    }));
}

// Initialize tutorial button in settings
export function initTutorialUI() {
    $('#rmr_start_tutorial').off('click').on('click', () => {
        startTutorial(0);
    });
}
