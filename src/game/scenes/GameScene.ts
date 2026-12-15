import Phaser from 'phaser'
import { PhaserGameHud } from '../presentation/PhaserGameHud.ts'
import type { MousePoint } from '../commands/CommandContext.ts'
import type { GameSession } from '../application/GameSession.ts'
import { DeathHelpTracker } from '../application/DeathHelpTracker.ts'
import { createRoomSession } from '../content/createRoomSession.ts'
import { ROOM_OBJECTS } from '../content/room.ts'
import { createGameWorldState, getTutorialFeatureUnlocks } from '../content/tutorialRooms.ts'
import { INPUT_BINDINGS } from '../presentation/InputBindings.ts'
import { PhaserGameOutcomePanel } from '../presentation/PhaserGameOutcomePanel.ts'
import { PhaserRoomView, WORLD_OBJECT_TEXTURE_URLS } from '../presentation/PhaserRoomView.ts'
import { InlineCommandInputView } from '../presentation/InlineCommandInputView.ts'
import { TimeDilationGlitchView } from '../presentation/TimeDilationGlitchView.ts'
import { ThrowGlitchView } from '../presentation/ThrowGlitchView.ts'
import { EMPTY_ACC_PREVIEW, accFeedbackStage, finishesAccArgument, resolveAccPreview, type AccPreview } from '../commands/accPreview.ts'
import type { WorldState } from '../domain/WorldState.ts'
import { musicDegradeHz } from '../presentation/MusicDegrade.ts'
import { isCurrentRoomEmpty } from '../domain/emptyRoom.ts'
import { gameMusic, gameSceneMix, musicSwitchCue, themeAfterRoom } from '../presentation/BackgroundMusicView.ts'
import { GameAudioView } from '../presentation/GameAudioView.ts'
import { gameSoundEngine } from '../presentation/SoundEngine.ts'
import { MacroIndicatorView } from '../presentation/MacroIndicatorView.ts'
import { CommandLog } from '../commands/CommandLog.ts'
import type { CommandResult } from '../commands/CommandResult.ts'
import { PhaserCommandLogView } from '../presentation/PhaserCommandLogView.ts'
import { IMMUNE_MESSAGE, PhaserErrorFloatView } from '../presentation/PhaserErrorFloatView.ts'
import { WORLD_VIEW_OFFSET_Y, screenToRoomY } from '../presentation/worldViewLayout.ts'
import { beginRoomScroll, type RoomScrollTransition } from '../presentation/RoomScrollTransition.ts'
import { BossIntroSequence } from './bossIntroSequence.ts'
import { bossIntroDurationMs } from '../presentation/bossIntroTimeline.ts'
import { RoomAmbienceView } from '../presentation/RoomAmbienceView.ts'
import type { TutorialHudContext } from '../presentation/StagedTutorialPrompts.ts'
import {
    isValidCommandSlot,
    RECORD_HOLD_DURATION_MS,
    RECORD_HOLD_SHOW_DELAY_MS,
    type CommandSlot,
} from '../application/commandSlots.ts'
import { CommandEditorOverlay } from './CommandEditorOverlay.ts'
import {
    createUiCamera,
    handleTopLevelChildAdded,
    isolateCameraLayers,
} from '../presentation/cameraIsolation.ts'
import {
    enterOpensCommandInput,
    loadCommandTypingMode,
    shiftOpensCommandInput,
    shiftReleaseClosesCommandInput,
    type CommandTypingMode,
  DEFAULT_COMMAND_TYPING_MODE,
} from '../application/gameSettings.ts'

/** The colour behind the room, around its walls. */
const WORLD_BACKGROUND_COLOR = '#0b141d'
/** Keys still handled while the Boss Intro plays: pausing, and movement held through to the fight. */
const BOSS_INTRO_PASSTHROUGH_KEYS: ReadonlySet<string> = new Set([
    ' ',
    'space',
    'p',
    'escape',
    ...Object.values(INPUT_BINDINGS.movement).flat(),
])
/** Whether `acc` accepts `$mouse`; shared by the command and its Throw Glitch preview. */
const ALLOW_MOUSE_TARGET = false

export class GameScene extends Phaser.Scene {
    private session!: GameSession
    private inlineCommandInputView: InlineCommandInputView | undefined
    private readonly roomView = new PhaserRoomView()
    private readonly ambienceView = new RoomAmbienceView()
    private outcomePanel: PhaserGameOutcomePanel | undefined
    private hud: PhaserGameHud | undefined
    private commandEditor: CommandEditorOverlay | undefined
    private readonly glitchView = new TimeDilationGlitchView()
    private readonly throwGlitchView = new ThrowGlitchView()
    private readonly audioView = new GameAudioView()
    private uiCamera?: Phaser.Cameras.Scene2D.Camera

    private resumeFromSave = false
    private startingRoomId?: string
    private initialOpenCommandEditor = false
    private allowRecordedCommands = false
    private playResetGlitch = false
    /** tutorial2 holds its command prompts back until the first RESET from Game Over. */
    private commandPromptsUnlocked = false
    /** Reloaded from storage on each create; only New Game (TitleScene) clears it. */
    private deathHelp = new DeathHelpTracker()
    private commandTypingMode: CommandTypingMode = DEFAULT_COMMAND_TYPING_MODE
    private customCommandTypingMode?: CommandTypingMode
    private enteredByShift = false
    private slotHoldTimer?: Phaser.Time.TimerEvent
    private heldSlotKey?: string
    private slotHoldStartedRoomId?: string
    private slotHoldRecorded = false
    private tutorial3RecordedSlot?: CommandSlot
    private tutorial3ExecutedSlot?: CommandSlot
    private savedTutorialRoomId: string | null = null
    private readonly macroIndicatorView = new MacroIndicatorView()
    private readonly commandLog = new CommandLog()
    private readonly commandLogView = new PhaserCommandLogView(() => this.configureCameraFilters())
    private readonly errorFloatView = new PhaserErrorFloatView(() => this.configureCameraFilters())
    /** The Player Character's last rendered position in Room coordinates. */
    private playerPosition: { x: number; y: number } | undefined
    /** The cursor in Room coordinates, once it has been over the game; the source of the Mouse Target. */
    private mousePoint: MousePoint | undefined
    /** The room the player was in last frame; entering a different one is a Save Point. */
    private lastRoomId: string | null = null
    private isPaused = false
    private cursorVisible: boolean | undefined
    private roomScroll: RoomScrollTransition | undefined
    /** Walking into a Boss's Room: dormant Boss, a short delay, then the Boss Intro (the game stands still). */
    private readonly bossIntro = new BossIntroSequence({
        scene: this,
        setDormant: (objectId, dormant) => this.session.setDormant(objectId, dormant),
        bossDisplay: (objectId) => this.roomView.getObjectDisplay(objectId),
        mainCamera: () => this.cameras?.main,
        glitch: (strength) => this.glitchView.triggerWorldGlitch(strength),
        // Command Mode is forced to end as the intro starts; that frame still runs, so every view follows.
        onIntroStart: () => {
            this.closeCommandInput()
            gameMusic.cueArenaGuitarIn(bossIntroDurationMs())
        },
    })

    constructor() {
        super({ key: 'game' })
    }

    init(data?: {
        resumeFromSave?: boolean
        startingRoomId?: string
        openCommandEditor?: boolean
        commandTypingMode?: CommandTypingMode
        allowRecordedCommands?: boolean
        playResetGlitch?: boolean
        commandPromptsUnlocked?: boolean
    }): void {
        this.resumeFromSave = data?.resumeFromSave === true
        this.startingRoomId = data?.startingRoomId
        this.initialOpenCommandEditor = data?.openCommandEditor === true
        this.customCommandTypingMode = data?.commandTypingMode
        this.allowRecordedCommands = data?.allowRecordedCommands === true
        this.playResetGlitch = data?.playResetGlitch === true
        this.commandPromptsUnlocked = data?.commandPromptsUnlocked === true
    }

    preload(): void {
        for (const [textureKey, imageUrl] of Object.entries(WORLD_OBJECT_TEXTURE_URLS)) {
            this.load.image(textureKey, imageUrl)
        }
    }

    create(): void {
        this.isPaused = false
        this.deathHelp = new DeathHelpTracker()
        this.cursorVisible = undefined
        this.commandTypingMode = this.customCommandTypingMode ?? loadCommandTypingMode()
        this.tutorial3RecordedSlot = undefined
        this.tutorial3ExecutedSlot = undefined
        this.commandLog.clear()
        this.playerPosition = undefined
        this.session = createRoomSession({
            movementBindings: INPUT_BINDINGS.movement,
            worldState: createGameWorldState(ROOM_OBJECTS, this.startingRoomId),
            allowMouseTarget: ALLOW_MOUSE_TARGET,
        })
        const previouslySavedTutorialRoomId = this.session.getSavedCurrentRoomId()
        if (!this.resumeFromSave || !this.session.loadSavedState()) {
            this.session.saveCurrentState()
        }
        const worldState = this.session.getWorldState()
        this.savedTutorialRoomId = previouslySavedTutorialRoomId ?? this.session.getSavedCurrentRoomId()
        this.lastRoomId = worldState.currentRoomId
        if (this.cameras?.main?.setBackgroundColor) {
            this.cameras.main.setBackgroundColor(WORLD_BACKGROUND_COLOR)
        }
        this.cameras?.main?.setScroll?.(0, -WORLD_VIEW_OFFSET_Y)
        this.roomView.setOverlayOffsetY(WORLD_VIEW_OFFSET_Y)
        this.uiCamera = createUiCamera(this)
        this.roomView.mount(this, worldState, false)
        this.ambienceView.mount(this)
        this.audioView.reset(worldState, this.session.inputMode)
        gameMusic.mount(this)
        this.syncMusic()
        this.hud = new PhaserGameHud(this, this.uiCamera)
        this.hud.update(
            worldState,
            this.session.inputMode,
            this.commandTypingMode,
            this.getTutorialHudContext(),
        )
        this.outcomePanel = new PhaserGameOutcomePanel(
            this,
            (choice) => {
                // Leaving the game-over screen, either way, starts the music again from the top.
                gameMusic.restart()
                if (choice === 'reset') {
                    this.scene.restart({
                        resumeFromSave: true,
                        startingRoomId: this.startingRoomId,
                        playResetGlitch: true,
                        commandPromptsUnlocked: true,
                    })
                } else {
                    this.scene.start('title')
                }
            },
        )

        this.mousePoint = undefined
        this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
            this.mousePoint = { x: pointer.x, y: screenToRoomY(pointer.y) }
        })

        const inlineCommandInputView = new InlineCommandInputView()
        this.inlineCommandInputView = inlineCommandInputView
        inlineCommandInputView.mount(
            this,
            (rawText) => {
                if (rawText.trim().length === 0) {
                    this.session.enterMovementMode()
                    inlineCommandInputView.setVisible(false)
                    this.enteredByShift = false
                    return
                }
                const result = this.submitAndShow(rawText)
                this.audioView.playCommandResult(result.status === 'success')
                inlineCommandInputView.setVisible(false)
                this.enteredByShift = false
            },
            (rawText, cursorIndex) =>
                this.session.getCommandCompletionCandidates(rawText, cursorIndex),
            () => this.session.getWorldState().commandHistory,
        )
        inlineCommandInputView.setKeyGate(this.handleKeyDown)
        inlineCommandInputView.setArgumentFinishProbe((before, after) =>
            finishesAccArgument(this.session.getWorldState(), before, after, ALLOW_MOUSE_TARGET ? this.mousePoint : undefined),
        )

        this.commandEditor = new CommandEditorOverlay(this, this.session)
        this.commandEditor.mount()
        this.macroIndicatorView.mount(this)
        this.commandLogView.mount(this)
        this.errorFloatView.mount(this)
        this.glitchView.mount(this, this.uiCamera)
        this.throwGlitchView.mount(this)
        this.configureCameraFilters()
        if (this.playResetGlitch) {
            this.playResetGlitch = false
            this.glitchView.triggerResetGlitch()
            this.audioView.playReset()
        }
        this.events.on(
            Phaser.Scenes?.Events?.ADDED_TO_SCENE ?? 'addedtoscene',
            this.handleObjectAddedToScene,
        )
        if (this.initialOpenCommandEditor) {
            this.commandEditor.open()
        }
        this.syncCursorVisibility()

        const keyboard = this.input.keyboard
        keyboard?.on('keyup', this.handleKeyUp)
        this.game.events.on(Phaser.Core.Events.BLUR, this.handleBlur)

        this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
            this.isPaused = false
            gameMusic.setSampleRate(undefined)
            this.setCursorVisible(true)
            this.cursorVisible = undefined
            this.roomScroll?.finish()
            this.roomScroll = undefined
            this.bossIntro.cancel()
            this.ambienceView.destroy()
            this.events.off(
                Phaser.Scenes?.Events?.ADDED_TO_SCENE ?? 'addedtoscene',
                this.handleObjectAddedToScene,
            )
            if (this.uiCamera) {
                this.cameras?.remove?.(this.uiCamera, true)
                this.uiCamera = undefined
            }
            keyboard?.off('keyup', this.handleKeyUp)
            this.game.events.off(Phaser.Core.Events.BLUR, this.handleBlur)
            this.commandEditor?.destroy()
            this.commandEditor = undefined
            this.slotHoldTimer?.remove()
            this.slotHoldTimer = undefined
            this.macroIndicatorView.destroy()
            this.commandLogView.destroy()
            this.errorFloatView.destroy()
            this.glitchView.destroy()
            this.throwGlitchView.clear()
            this.audioView.clear()
            inlineCommandInputView.destroy()
            this.roomView.destroy()
            this.hud?.destroy()
            this.hud = undefined
            this.outcomePanel?.destroy()
            this.outcomePanel = undefined
            if (this.inlineCommandInputView === inlineCommandInputView) {
                this.inlineCommandInputView = undefined
            }
        })
    }

    update(_time: number, delta: number): void {
        // While the camera scrolls to the next room, or the Boss Intro plays, the game stands still.
        if (this.roomScroll) {
            if (!this.roomScroll.update(delta)) return
            this.roomScroll = undefined
            this.bossIntro.onRoomScrollEnded()
        }
        if (this.bossIntro.update(delta)) {
            this.glitchView.update(delta)
            return
        }
        this.session.update(delta)
        this.glitchView.setMode(this.session.inputMode)
        this.glitchView.update(delta)
        const worldState = this.session.getWorldState()
        this.syncMusic()
        let scrollFromRoomId: string | undefined
        const playerFrom = this.playerPosition
        if (worldState.currentRoomId !== this.lastRoomId) {
            // Leaving before the intro brings the Boss back into play, so the save below never holds it dormant.
            this.bossIntro.cancel()
            scrollFromRoomId = this.lastRoomId ?? undefined
            this.lastRoomId = worldState.currentRoomId
            this.savedTutorialRoomId = this.session.getSavedCurrentRoomId()
            if (worldState.currentRoomId === 'tutorial3') {
                this.tutorial3RecordedSlot = undefined
                this.tutorial3ExecutedSlot = undefined
            }
            // Entering a room is a Save Point, so RESET reloads from the room's entrance state.
            if (worldState.outcome === 'playing') {
                this.session.saveCurrentState()
            }
        }

        const player = worldState.worldObjects.find(
            (object) => object.id === 'player' || object.metadata.role === 'player',
        )
        if (player) {
            const pos = this.session.getRenderPosition(player.id)
            const px = pos?.x ?? (player.state as Record<string, unknown> | undefined)?.x
            const py = pos?.y ?? (player.state as Record<string, unknown> | undefined)?.y
            if (typeof px === 'number' && typeof py === 'number') {
                this.playerPosition = { x: px, y: py }
                this.inlineCommandInputView?.setPlayerPosition(px, py + WORLD_VIEW_OFFSET_Y)
                this.macroIndicatorView.setPlayerPosition(px, py + WORLD_VIEW_OFFSET_Y)
            }
        }

        if (this.session.isMoveInputHeld()) this.roomView.cancelExecutePose()
        const accPreview = this.resolveDraftPreview(worldState)
        const accStage = accFeedbackStage(this.session.inputMode === 'command', accPreview)
        gameMusic.setSampleRate(musicDegradeHz(accStage))
        this.glitchView.setAccStage(accStage)
        this.roomView.update(
            worldState,
            (objectId) => this.session.getRenderPosition(objectId),
            delta,
            this.session.inputMode,
            accPreview,
        )
        this.throwGlitchView.update(worldState, accPreview, (id) => this.roomView.getObjectDisplay(id).sprite, delta)
        this.ambienceView.update(worldState, delta * this.session.getTimeScale(), (objectId) => {
            const sprite = this.roomView.getObjectDisplay(objectId).sprite
            return sprite
                ? { x: sprite.x, y: sprite.y, width: sprite.displayWidth, height: sprite.displayHeight, visible: sprite.visible }
                : undefined
        })
        this.audioView.update(worldState, this.session.inputMode)
        if (scrollFromRoomId && this.cameras?.main) {
            this.roomScroll = beginRoomScroll({
                scene: this,
                mainCamera: this.cameras.main,
                uiCamera: this.uiCamera,
                roomView: this.roomView,
                state: worldState,
                fromRoomId: scrollFromRoomId,
                playerId: 'player',
                playerFrom,
                backgroundColor: WORLD_BACKGROUND_COLOR,
            })
            if (this.roomScroll) this.bossIntro.onRoomScrollStarted(worldState, scrollFromRoomId)
        }
        this.outcomePanel?.update(worldState, this.roomView.isGameOverReady(worldState))
        this.syncCursorVisibility()
        this.hud?.update(
            worldState,
            this.session.inputMode,
            this.commandTypingMode,
            this.getTutorialHudContext(),
        )
        this.deathHelp.observe(worldState)
        this.hud?.setHelpPopupVisible(this.deathHelp.isHelpVisible(worldState))
        this.commandEditor?.update(delta)
        this.errorFloatView.update(delta)

        if (worldState.outcome === 'game-over') {
            this.slotHoldTimer?.remove()
            this.slotHoldTimer = undefined
            this.heldSlotKey = undefined
            this.slotHoldStartedRoomId = undefined
            this.slotHoldRecorded = false
            this.macroIndicatorView.cancelHoldProgress()
            this.closeCommandInput()
        }
    }

    /** Leaves Command Mode, clearing and hiding the Command Input. */
    private closeCommandInput(): void {
        if (this.session.inputMode !== 'command') return
        this.session.enterMovementMode()
        this.inlineCommandInputView?.clearInput()
        this.inlineCommandInputView?.setVisible(false)
        this.enteredByShift = false
    }

    public isCommandEditorOpen(): boolean {
        return this.commandEditor?.isOpen() ?? false
    }

    public isRecordedCommandsAllowed(): boolean {
        return this.allowRecordedCommands
    }

    public getCommandTypingMode(): CommandTypingMode {
        return this.commandTypingMode
    }

    public setCommandTypingMode(mode: CommandTypingMode): void {
        this.commandTypingMode = mode
        this.customCommandTypingMode = mode
    }

    public toggleCommandEditor(): void {
        this.commandEditor?.toggle()
        this.syncCursorVisibility()
    }

    public openCommandEditor(): void {
        this.commandEditor?.open()
        this.syncCursorVisibility()
    }

    public closeCommandEditor(): void {
        this.commandEditor?.close()
        this.syncCursorVisibility()
    }

    public getCommandEditor(): CommandEditorOverlay | undefined {
        return this.commandEditor
    }

    public getGlitchView(): TimeDilationGlitchView {
        return this.glitchView
    }

    public getUiCamera(): Phaser.Cameras.Scene2D.Camera | undefined {
        return this.uiCamera
    }

    public openPause(): void {
        if (this.scene.isActive('pause')) return
        this.deathHelp.dismiss(this.session.getWorldState().currentRoomId)
        this.hud?.setHelpPopupVisible(false)
        this.session.releaseAllKeys()
        // Shift is no longer tracked while paused, so a Shift-opened prompt stays open until Enter.
        this.enteredByShift = false
        this.slotHoldTimer?.remove()
        this.slotHoldTimer = undefined
        this.heldSlotKey = undefined
        this.slotHoldStartedRoomId = undefined
        this.slotHoldRecorded = false
        this.macroIndicatorView.cancelHoldProgress()
        ;(this.session as unknown as {
            dependencies: { simulationClock: { setTimeScale: (scale: number) => void } }
        }).dependencies.simulationClock.setTimeScale(0)
        this.isPaused = true
        this.syncCursorVisibility()
        this.syncMusic()
        this.scene.launch('pause')
        this.scene.pause()
    }

    /**
     * The music keeps time across scenes; this scene only picks the mix (silent once the game is over, melody alone
     * under the pause menu, silent in an empty room) and turns the theme to the arena's once the arena is entered. A cut to or from the menu
     * melody lands together with its sound effect (pause opened, game started or resumed).
     */
    private syncMusic(): void {
        const { currentRoomId: roomId, outcome } = this.session.getWorldState()
        gameMusic.setTheme(themeAfterRoom(roomId, gameMusic.getTheme()))
        const emptyRoom = isCurrentRoomEmpty(this.session.getWorldState())
        const mix = gameSceneMix(roomId, this.isPaused, outcome === 'game-over', emptyRoom)
        const cue = musicSwitchCue(gameMusic.getMix(), mix)
        gameMusic.setMix(mix)
        // The pause menu's melody (and the game-over silence) is never degraded; `update` crushes it again on return.
        if (mix !== 'full') gameMusic.setSampleRate(undefined)
        if (cue) gameSoundEngine.play(cue)
    }

    public resumeFromPause(): void {
        this.isPaused = false
        this.syncMusic()
        this.scene.resume()
        this.session.syncTimeScale()
        this.syncCursorVisibility()
    }

    private shouldShowCursor(): boolean {
        const outcome = this.session?.getWorldState?.().outcome
        return Boolean(
            this.isPaused ||
            this.isCommandEditorOpen() ||
            this.outcomePanel?.menuActive ||
            outcome === 'congratulations',
        )
    }

    private setCursorVisible(visible: boolean): void {
        if (this.cursorVisible === visible) return
        this.cursorVisible = visible
        this.input?.setDefaultCursor?.(visible ? '' : 'none')
    }

    private syncCursorVisibility(): void {
        this.setCursorVisible(this.shouldShowCursor())
    }

    // Returns whether the command input should process the key event.
    private readonly handleKeyDown = (event: KeyboardEvent): boolean => {
        if (this.commandEditor?.isModalPromptOpen?.()) {
            return false
        }

        const key = event.key.toLowerCase()

        if (key === 'f1') {
            event.preventDefault()
            this.toggleCommandEditor()
            return false
        }

        if (this.outcomePanel?.menuActive) {
            event.preventDefault()
            if (key === 'arrowleft' || key === 'a' || key === 'arrowup' || key === 'w') {
                this.outcomePanel.moveSelection(-1)
                gameSoundEngine.play('uiMove')
            } else if (key === 'arrowright' || key === 'd' || key === 'arrowdown' || key === 's') {
                this.outcomePanel.moveSelection(1)
                gameSoundEngine.play('uiMove')
            } else if (key === 'enter' && !event.repeat) {
                gameSoundEngine.play('uiConfirm')
                this.outcomePanel.confirmSelection()
            }
            return false
        }

        if (this.session.getWorldState().outcome !== 'playing') {
            event.preventDefault()
            return false
        }

        // During the Boss Intro only pausing and the movement keys (held for when it ends) get through.
        if (this.bossIntro.isPlaying() && !BOSS_INTRO_PASSTHROUGH_KEYS.has(key)) {
            event.preventDefault()
            return false
        }

        if (this.session.inputMode === 'movement') {
            this.roomView.cancelExecutePose()
            const unlocks = getTutorialFeatureUnlocks(
                this.session.getWorldState().currentRoomId,
                this.savedTutorialRoomId,
                { allowRecordedCommands: this.allowRecordedCommands },
            )

            if ((key === ' ' || key === 'space' || key === 'p' || key === 'escape') && !this.outcomePanel?.menuActive) {
                event.preventDefault()
                if (!event.repeat) {
                    this.openPause()
                }
                return false
            }

            if (key === 'r' && !event.ctrlKey && !event.metaKey && !event.altKey) {
                event.preventDefault()
                if (!event.repeat && this.canResetRoom()) {
                    this.resetRoom()
                }
                return false
            }

            if (key === 'shift') {
                event.preventDefault()
                if (unlocks.commandInput && shiftOpensCommandInput(this.commandTypingMode) && !event.repeat) {
                    this.openCommandInput(true)
                }
                return false
            }

            if (key === 'enter' || key === 'tab') {
                event.preventDefault()
                if (unlocks.commandInput && enterOpensCommandInput(this.commandTypingMode) && !event.repeat) {
                    this.openCommandInput(false)
                }
                return false
            }

            if (INPUT_BINDINGS.attack.keys.includes(key)) {
                event.preventDefault()
                if (!event.repeat) {
                    this.attackAndShow()
                }
                return false
            }

            if (isValidCommandSlot(key) && unlocks.recordedCommands) {
                event.preventDefault()
                if (event.repeat || this.heldSlotKey !== undefined) {
                    return false
                }
                const slot = Number(key) as CommandSlot
                this.heldSlotKey = key
                this.slotHoldStartedRoomId = this.session.getWorldState().currentRoomId ?? undefined
                this.slotHoldRecorded = false
                const slotHoldStartedRoomId = this.slotHoldStartedRoomId
                this.macroIndicatorView.startHoldProgress(
                    slot,
                    RECORD_HOLD_DURATION_MS,
                    RECORD_HOLD_SHOW_DELAY_MS,
                )
                this.slotHoldTimer?.remove()
                this.slotHoldTimer = this.time.delayedCall(RECORD_HOLD_DURATION_MS, () => {
                    this.slotHoldRecorded = true
                    const result = this.session.recordLastCommandToSlot(slot)
                    if (result.success && result.command) {
                        if (
                            slotHoldStartedRoomId === 'tutorial3' &&
                            this.session.getWorldState().currentRoomId === 'tutorial3'
                        ) {
                            this.tutorial3RecordedSlot = slot
                        }
                        this.macroIndicatorView.showRecordSuccess(slot, result.command)
                    } else {
                        this.macroIndicatorView.showRecordEmpty()
                    }
                })
                return false
            }

            this.session.keyDown(key)
            event.preventDefault()
            return false
        }

        if (key === 'shift') {
            return false
        }

        const { typeable } = this.session.keyDown(key)
        return typeable
    }

    /** While true, letter keys belong to the command input rather than to hotkeys. */
    public isTypingCommand(): boolean {
        return this.session.inputMode === 'command'
    }

    /** Room Reset requested from the pause menu; same guard and effect as pressing R. */
    public resetRoomFromMenu(): void {
        if (this.canResetRoom()) this.resetRoom()
    }

    private canResetRoom(): boolean {
        return this.session.getWorldState().outcome === 'playing' && !this.isCommandEditorOpen() && !this.bossIntro.isPlaying()
    }

    // Room Reset: back to the Save Slot's record (written on entering the room), without
    // rewriting it. With no record yet, this is a fresh start like the RESET choice.
    private resetRoom(): void {
        this.bossIntro.cancel()
        gameMusic.restart()
        if (!this.session.loadSavedState()) {
            this.scene.restart({
                resumeFromSave: false,
                startingRoomId: this.startingRoomId,
                playResetGlitch: true,
                commandPromptsUnlocked: this.commandPromptsUnlocked,
            })
            return
        }
        this.slotHoldTimer?.remove()
        this.slotHoldTimer = undefined
        this.heldSlotKey = undefined
        this.slotHoldStartedRoomId = undefined
        this.slotHoldRecorded = false
        this.macroIndicatorView.cancelHoldProgress()
        this.glitchView.setMode(this.session.inputMode)
        this.inlineCommandInputView?.clearInput()
        this.inlineCommandInputView?.setVisible(false)
        this.enteredByShift = false

        const worldState = this.session.getWorldState()
        this.savedTutorialRoomId = this.session.getSavedCurrentRoomId()
        if (worldState.currentRoomId === 'tutorial3') {
            this.tutorial3RecordedSlot = undefined
            this.tutorial3ExecutedSlot = undefined
        }
        this.lastRoomId = worldState.currentRoomId
        this.throwGlitchView.clear()
        this.roomView.mount(this, worldState, false)
        this.hud?.destroy()
        this.hud = new PhaserGameHud(this, this.uiCamera)
        this.hud.update(
            worldState,
            this.session.inputMode,
            this.commandTypingMode,
            this.getTutorialHudContext(),
        )
        this.configureCameraFilters()
        this.syncCursorVisibility()
        this.audioView.reset(worldState, this.session.inputMode)
        this.audioView.playReset()
        this.glitchView.triggerResetGlitch()
    }

    /** What the command draft names: the Throw Glitch marks it and the command pose follows it. */
    private resolveDraftPreview(worldState: WorldState): AccPreview {
        const draft = this.session.inputMode === 'command' ? this.inlineCommandInputView?.getValue() : undefined
        return draft
            ? resolveAccPreview(worldState, draft, ALLOW_MOUSE_TARGET ? this.mousePoint : undefined)
            : EMPTY_ACC_PREVIEW
    }

    /** Submits a command, then shows it in the Command Log and floats a rejection above the player. */
    private submitAndShow(rawText: string): CommandResult {
        const result = this.session.submitCommand(rawText, { mouse: this.mousePoint })
        this.commandLog.record(rawText, result)
        this.commandLogView.render(this.commandLog.entries)
        if (result.status === 'success') this.roomView.playExecutePose()
        if (result.status === 'rejected' && this.playerPosition) {
            this.errorFloatView.spawn(result.feedback.text, this.playerPosition.x, this.playerPosition.y)
        }
        return result
    }

    /** Attacks; a target that held weapons cannot hurt answers like a rejected command. */
    private attackAndShow(): void {
        if (this.session.attack()?.status !== 'immune' || !this.playerPosition) return
        this.errorFloatView.spawn(IMMUNE_MESSAGE, this.playerPosition.x, this.playerPosition.y)
        this.audioView.playCommandResult(false)
    }

    private getTutorialHudContext(): TutorialHudContext {
        return {
            commandDraft: this.inlineCommandInputView?.getValue(),
            commandOpenedByShift: this.enteredByShift,
            recordedSlot: this.tutorial3RecordedSlot,
            executedSlot: this.tutorial3ExecutedSlot,
            allowRecordedCommands: this.allowRecordedCommands,
            commandPromptsUnlocked: this.commandPromptsUnlocked,
        }
    }

    private getUiElements(): Phaser.GameObjects.GameObject[] {
        const elements: Phaser.GameObjects.GameObject[] = []
        if (this.hud?.getRoot) elements.push(this.hud.getRoot())
        const inlineContainer = this.inlineCommandInputView?.getContainer?.()
        if (inlineContainer) elements.push(inlineContainer)
        const macroContainer = this.macroIndicatorView?.getContainer?.()
        if (macroContainer) elements.push(macroContainer)
        if (this.outcomePanel?.getPanels) elements.push(...this.outcomePanel.getPanels())
        const logContainer = this.commandLogView.getContainer()
        if (logContainer) elements.push(logContainer)
        const errorFloatContainer = this.errorFloatView.getContainer()
        if (errorFloatContainer) elements.push(errorFloatContainer)
        const editorContainer = this.commandEditor?.getContainer?.()
        if (editorContainer) elements.push(editorContainer)
        if (this.roomView?.getOverlayElements) {
            elements.push(...this.roomView.getOverlayElements())
        }
        return elements
    }

    private configureCameraFilters(): void {
        const topLevelChildren = this.children?.getChildren ? this.children.getChildren() : []
        isolateCameraLayers(this.cameras?.main, this.uiCamera, topLevelChildren, this.getUiElements())
    }

    private readonly handleObjectAddedToScene = (child: Phaser.GameObjects.GameObject): void => {
        handleTopLevelChildAdded(this.cameras?.main, this.uiCamera, child, this.getUiElements())
    }

    private openCommandInput(byShift: boolean): void {
        this.session.enterCommandMode()
        this.roomView.cancelExecutePose()
        this.glitchView.setMode('command')
        this.inlineCommandInputView?.setVisible(true)
        this.enteredByShift = byShift && shiftReleaseClosesCommandInput(this.commandTypingMode)
    }

    private readonly handleKeyUp = (event: KeyboardEvent): void => {
        const key = event.key.toLowerCase()
        this.session.keyUp(key)

        if (key === 'shift' && this.enteredByShift && this.session.inputMode === 'command') {
            if (this.inlineCommandInputView && this.inlineCommandInputView.getValue().trim().length > 0) {
                this.inlineCommandInputView.submit()
            } else {
                this.session.enterMovementMode()
                this.inlineCommandInputView?.clearInput()
                this.inlineCommandInputView?.setVisible(false)
            }
        }
        if (key === 'shift') this.enteredByShift = false

        if (this.heldSlotKey && key === this.heldSlotKey) {
            this.slotHoldTimer?.remove()
            this.slotHoldTimer = undefined
            const slotHoldStartedRoomId = this.slotHoldStartedRoomId
            if (!this.slotHoldRecorded) {
                this.macroIndicatorView.cancelHoldProgress()
                if (this.session.inputMode === 'movement' && this.session.getWorldState().outcome === 'playing') {
                    const slot = Number(key) as CommandSlot
                    const command = this.session.getCommandSlot(slot)
                    if (command) {
                        this.submitAndShow(command)
                        if (
                            slotHoldStartedRoomId === 'tutorial3' &&
                            this.session.getWorldState().currentRoomId === 'tutorial3' &&
                            this.tutorial3RecordedSlot !== undefined
                        ) {
                            this.tutorial3ExecutedSlot = slot
                        }
                        this.macroIndicatorView.showExecutedCommand(slot, command)
                    } else {
                        this.macroIndicatorView.showSlotEmpty(slot)
                    }
                }
            }
            this.heldSlotKey = undefined
            this.slotHoldStartedRoomId = undefined
            this.slotHoldRecorded = false
        }
    }

    private readonly handleBlur = (): void => {
        this.session.releaseAllKeys()
        this.slotHoldTimer?.remove()
        this.slotHoldTimer = undefined
        this.heldSlotKey = undefined
        this.slotHoldStartedRoomId = undefined
        this.slotHoldRecorded = false
        this.macroIndicatorView.cancelHoldProgress()
        if (this.enteredByShift && this.session.inputMode === 'command') {
            this.session.enterMovementMode()
            this.inlineCommandInputView?.clearInput()
            this.inlineCommandInputView?.setVisible(false)
            this.enteredByShift = false
        }
    }
}
