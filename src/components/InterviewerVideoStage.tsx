'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  Captions,
  Loader2,
  Mic,
  Timer,
  User,
  Video,
  VideoOff,
  Wifi,
} from 'lucide-react';
import type { Messages } from '@/lib/i18n/types';
import {
  type InterviewerAvatarState,
  type InterviewerPersona,
  extractLatestCaptionExcerpt,
  getAnswerPacingLevel,
  getInterviewerPersona,
} from '@/lib/interview/personas';
import { formatDuration } from '@/lib/text-utils';
import type { InterviewType } from '@/lib/types';

interface InterviewerVideoStageProps {
  interviewType: InterviewType;
  company?: string;
  targetRole: string;
  stageIndex: number;
  totalStages: number;
  elapsedSeconds: number;
  turnAnswerSeconds: number;
  avatarState: InterviewerAvatarState;
  speechRate: number;
  liveCaptionText: string;
  isMicActive: boolean;
  sfxEnabled: boolean;
  onToggleSfx: () => void;
  i18n: Messages;
}

function HairBackLayer({ persona }: { persona: InterviewerPersona }) {
  if (persona.hairStyle === 'long-wave') {
    return (
      <path
        d="M114 114 C108 70, 134 40, 180 40 C226 40, 252 70, 246 114 C250 156, 246 196, 232 214 L214 204 L146 204 L128 214 C114 196, 110 156, 114 114 Z"
        fill={persona.hairColor}
      />
    );
  }
  if (persona.hairStyle === 'bob' || persona.hairStyle === 'silver-bob') {
    return (
      <path
        d="M116 112 C113 68, 136 42, 180 42 C224 42, 247 68, 244 112 C246 146, 239 172, 224 182 L136 182 C121 172, 114 146, 116 112 Z"
        fill={persona.hairColor}
      />
    );
  }
  return null;
}

function HairFrontLayer({ persona }: { persona: InterviewerPersona }) {
  switch (persona.hairStyle) {
    case 'long-wave':
      return (
        <path
          d="M126 108 C128 66, 152 47, 180 47 C210 47, 232 66, 234 108 C222 86, 200 76, 174 82 C154 86, 138 92, 126 108 Z"
          fill={persona.hairColor}
        />
      );
    case 'bob':
    case 'silver-bob':
      return (
        <path
          d="M124 108 C126 64, 150 46, 180 46 C210 46, 234 64, 236 108 C222 88, 198 78, 180 78 C162 78, 138 88, 124 108 Z"
          fill={persona.hairColor}
        />
      );
    case 'textured':
      return (
        <path
          d="M125 104 C124 64, 148 44, 180 44 C214 44, 236 66, 235 104 C224 84, 206 72, 182 74 C160 76, 140 84, 125 104 Z"
          fill={persona.hairColor}
        />
      );
    case 'short-neat':
      return (
        <path
          d="M128 100 C128 62, 152 46, 180 46 C208 46, 232 62, 232 100 C220 79, 202 72, 180 72 C158 72, 140 79, 128 100 Z"
          fill={persona.hairColor}
        />
      );
    case 'side-part':
    default:
      return (
        <path
          d="M126 104 C126 64, 150 46, 180 46 C210 46, 234 64, 234 104 C220 82, 194 72, 166 78 C148 82, 135 90, 126 104 Z"
          fill={persona.hairColor}
        />
      );
  }
}

function InterviewerPortraitSvg({
  persona,
  avatarState,
  speechRate,
}: {
  persona: InterviewerPersona;
  avatarState: InterviewerAvatarState;
  speechRate: number;
}) {
  const isSpeaking = avatarState === 'speaking';
  const isListening = avatarState === 'listening';
  const isThinking = avatarState === 'thinking' || avatarState === 'synthesizing';

  const headMotionClass = isSpeaking
    ? 'avatar-sway'
    : isListening
      ? 'avatar-nod'
      : '';
  const mouthAnimDuration = `${(0.36 / Math.max(0.75, speechRate)).toFixed(2)}s`;
  const pupilOffsetX = isThinking ? 2.2 : 0;
  const pupilOffsetY = isThinking ? -1.4 : 0;

  return (
    <svg
      viewBox="0 0 360 270"
      aria-hidden="true"
      className="h-full w-full select-none"
    >
      <defs>
        <linearGradient id={`bg-${persona.type}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={persona.backdropFrom} />
          <stop offset="100%" stopColor={persona.backdropTo} />
        </linearGradient>
        <radialGradient id={`glow-${persona.type}`} cx="50%" cy="45%" r="50%">
          <stop offset="0%" stopColor={persona.accentColor} stopOpacity="0.28" />
          <stop offset="100%" stopColor={persona.accentColor} stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Studio Backdrop & Office Bokeh */}
      <rect width="360" height="270" fill={`url(#bg-${persona.type})`} />
      <rect width="360" height="270" fill={`url(#glow-${persona.type})`} />

      {/* Subtle blurred office architecture behind interviewer */}
      <rect x="26" y="24" width="68" height="118" rx="8" fill="#ffffff" fillOpacity="0.04" />
      <rect x="268" y="34" width="62" height="92" rx="8" fill="#ffffff" fillOpacity="0.035" />
      <circle cx="60" cy="54" r="18" fill={persona.accentColor} fillOpacity="0.1" />
      <circle cx="305" cy="70" r="24" fill={persona.accentColor} fillOpacity="0.08" />

      {/* Active speaking aura halo */}
      {isSpeaking && (
        <circle
          cx="180"
          cy="118"
          r="70"
          fill="none"
          stroke={persona.accentColor}
          strokeWidth="2.5"
          className="avatar-ring-pulse"
        />
      )}

      {/* Torso + Breathing Layer */}
      <g className="avatar-breathe">
        {/* Hair Back */}
        <HairBackLayer persona={persona} />

        {/* Shoulders / Suit Jacket */}
        <path
          d="M84 270 C88 214, 122 194, 180 194 C238 194, 272 214, 276 270 Z"
          fill={persona.outfitColor}
        />
        {/* Inner Shirt / Collar */}
        <path d="M150 194 L180 242 L210 194 Z" fill={persona.shirtColor} />
        {/* Lapels */}
        <path
          d="M148 195 L176 244 L156 270 L132 232 Z"
          fill="#0f172a"
          fillOpacity="0.24"
        />
        <path
          d="M212 195 L184 244 L204 270 L228 232 Z"
          fill="#0f172a"
          fillOpacity="0.24"
        />

        {/* Neck */}
        <rect x="163" y="156" width="34" height="44" rx="14" fill={persona.skinTone} />
        <path
          d="M163 166 C172 174, 188 174, 197 166"
          fill="#000000"
          fillOpacity="0.09"
        />

        {persona.hasNecklace && (
          <path
            d="M158 197 C168 208, 192 208, 202 197"
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="2"
            strokeLinecap="round"
          />
        )}

        {/* Head & Facial Expressions */}
        <g className={headMotionClass}>
          {/* Ears */}
          <ellipse cx="129" cy="119" rx="7" ry="12" fill={persona.skinTone} />
          <ellipse cx="231" cy="119" rx="7" ry="12" fill={persona.skinTone} />

          {/* Head */}
          <rect
            x="132"
            y="60"
            width="96"
            height="112"
            rx="46"
            fill={persona.skinTone}
          />

          {/* Subtle Cheek Blush */}
          <ellipse
            cx="150"
            cy="128"
            rx="9"
            ry="5"
            fill="#ef4444"
            fillOpacity="0.08"
          />
          <ellipse
            cx="210"
            cy="128"
            rx="9"
            ry="5"
            fill="#ef4444"
            fillOpacity="0.08"
          />

          {/* Optional Stubble */}
          {persona.hasStubble && (
            <path
              d="M138 134 C140 162, 160 172, 180 172 C200 172, 220 162, 222 134 C212 146, 196 150, 180 150 C164 150, 148 146, 138 134 Z"
              fill="#0f172a"
              fillOpacity="0.14"
            />
          )}

          {/* Hair Front */}
          <HairFrontLayer persona={persona} />

          {/* Eyebrows */}
          <path
            d={isListening ? 'M148 97 Q159 92 169 96' : 'M148 99 Q159 95 169 98'}
            fill="none"
            stroke={persona.hairColor}
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d={isThinking ? 'M191 96 Q201 91 212 96' : 'M191 98 Q201 95 212 99'}
            fill="none"
            stroke={persona.hairColor}
            strokeWidth="3"
            strokeLinecap="round"
          />

          {/* Eyes (Blink animation) */}
          <g className="avatar-blink">
            <ellipse cx="159" cy="112" rx="7.5" ry="5.5" fill="#ffffff" />
            <circle
              cx={159 + pupilOffsetX}
              cy={112 + pupilOffsetY}
              r="3.8"
              fill="#1e293b"
            />
            <circle cx={160.5 + pupilOffsetX} cy={110.5 + pupilOffsetY} r="1.2" fill="#ffffff" />

            <ellipse cx="201" cy="112" rx="7.5" ry="5.5" fill="#ffffff" />
            <circle
              cx={201 + pupilOffsetX}
              cy={112 + pupilOffsetY}
              r="3.8"
              fill="#1e293b"
            />
            <circle cx={202.5 + pupilOffsetX} cy={110.5 + pupilOffsetY} r="1.2" fill="#ffffff" />
          </g>

          {/* Glasses */}
          {persona.hasGlasses && (
            <g
              stroke="#0f172a"
              strokeWidth="2.2"
              fill="#ffffff"
              fillOpacity="0.06"
            >
              <rect x="144" y="102" width="30" height="20" rx="6" />
              <rect x="186" y="102" width="30" height="20" rx="6" />
              <line x1="174" y1="111" x2="186" y2="111" />
            </g>
          )}

          {/* Nose */}
          <path
            d="M180 113 L177 129 Q180 132 184 129"
            fill="none"
            stroke="#8b5e3c"
            strokeOpacity="0.35"
            strokeWidth="2"
            strokeLinecap="round"
          />

          {/* Mouth — Lip-sync vs Listening smile vs Thinking */}
          {isSpeaking ? (
            <g className="avatar-talk" style={{ animationDuration: mouthAnimDuration }}>
              <ellipse cx="180" cy="145" rx="10" ry="6.2" fill="#881337" />
              <path
                d="M173 142 Q180 144 187 142"
                fill="none"
                stroke="#ffffff"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </g>
          ) : isThinking ? (
            <path
              d="M170 145 Q180 146 190 143"
              fill="none"
              stroke="#7f1d1d"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          ) : (
            <path
              d={
                isListening
                  ? 'M167 142 Q180 151 193 142'
                  : 'M169 143 Q180 149 191 143'
              }
              fill="none"
              stroke="#7f1d1d"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
          )}
        </g>
      </g>
    </svg>
  );
}

export function InterviewerVideoStage({
  interviewType,
  company,
  targetRole,
  stageIndex,
  totalStages,
  elapsedSeconds,
  turnAnswerSeconds,
  avatarState,
  speechRate,
  liveCaptionText,
  isMicActive,
  sfxEnabled,
  onToggleSfx,
  i18n,
}: InterviewerVideoStageProps) {
  const copy = i18n.interview.videoStage;
  const persona = getInterviewerPersona(interviewType);
  const roleLabel = copy.personaRoles[interviewType];
  const stageTip = copy.stageTips[interviewType];

  const [captionsEnabled, setCaptionsEnabled] = useState(true);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCameraTracks = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (cameraEnabled && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [cameraEnabled]);

  const handleToggleCamera = async () => {
    if (cameraEnabled) {
      stopCameraTracks();
      setCameraEnabled(false);
      setCameraError(null);
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCameraError(copy.cameraDenied);
      return;
    }

    try {
      setCameraError(null);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraEnabled(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch {
      stopCameraTracks();
      setCameraEnabled(false);
      setCameraError(copy.cameraDenied);
    }
  };

  const stateBadgeLabel =
    avatarState === 'speaking'
      ? copy.stateSpeaking
      : avatarState === 'synthesizing'
        ? copy.stateSynthesizing
        : avatarState === 'thinking'
          ? copy.stateThinking
          : avatarState === 'listening'
            ? copy.stateListening
            : copy.stateIdle;

  const captionExcerpt = captionsEnabled
    ? extractLatestCaptionExcerpt(liveCaptionText, 145)
    : '';

  const pacingLevel = getAnswerPacingLevel(turnAnswerSeconds);
  const pacingLabel =
    pacingLevel === 'concise'
      ? copy.pacingConcise
      : pacingLevel === 'wrap-up'
        ? copy.pacingWrapUp
        : pacingLevel === 'long'
          ? copy.pacingLong
          : copy.pacingIdle;
  const pacingPercent = Math.min(100, Math.round((turnAnswerSeconds / 150) * 100));

  const ringClass =
    avatarState === 'speaking'
      ? 'ring-2 ring-emerald-400/80 border-emerald-500/60'
      : avatarState === 'listening'
        ? 'ring-2 ring-brand-400/80 border-brand-500/60'
        : 'border-slate-800';

  return (
    <div className="flex flex-col gap-2.5">
      {/* Main Video Call Frame */}
      <div
        className={`overflow-hidden rounded-2xl border bg-slate-950 shadow-lg transition-all ${ringClass}`}
      >
        <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-950">
          <InterviewerPortraitSvg
            persona={persona}
            avatarState={avatarState}
            speechRate={speechRate}
          />

          {/* Top Call HUD */}
          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between gap-2 bg-gradient-to-b from-slate-950/75 via-slate-950/30 to-transparent px-3 py-2.5 text-[11px] text-white">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-rose-600/90 px-2 py-0.5 text-[10px] font-bold tracking-wider text-white shadow-sm">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                {copy.liveBadge}
              </span>
              <span className="rounded-md bg-slate-900/75 px-2 py-0.5 font-mono text-[11px] text-slate-200 backdrop-blur-sm">
                {formatDuration(elapsedSeconds)}
              </span>
              {totalStages > 1 && (
                <span className="hidden rounded-md bg-indigo-950/80 px-2 py-0.5 text-[10px] font-medium text-indigo-200 backdrop-blur-sm sm:inline">
                  {stageIndex + 1}/{totalStages} · {targetRole}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 rounded-md bg-slate-900/75 px-2 py-0.5 text-[10px] text-emerald-300 backdrop-blur-sm">
              <Wifi className="h-3 w-3" />
              <span className="font-semibold">{copy.hdBadge}</span>
            </div>
          </div>

          {/* Stage Handover / Joining Transition Overlay */}
          {avatarState === 'joining' && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-slate-950/80 backdrop-blur-sm">
              <Loader2 className="h-6 w-6 animate-spin text-brand-400" />
              <span className="text-xs font-medium text-slate-100">
                {copy.joiningRoom(persona.name)}
              </span>
            </div>
          )}

          {/* Lower-Third Interviewer Nameplate */}
          <div className="pointer-events-none absolute bottom-3 left-3 z-10 max-w-[60%] rounded-xl border border-white/10 bg-slate-950/75 px-3 py-2 text-white backdrop-blur-md">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold tracking-tight text-white">
                {persona.name}
              </span>
              {avatarState === 'speaking' && (
                <span className="flex h-3 items-center gap-0.5">
                  {[0, 1, 2, 3].map((bar) => (
                    <span
                      key={bar}
                      style={{ animationDelay: `${bar * 120}ms` }}
                      className="h-3 w-0.5 animate-wave rounded-full bg-emerald-400"
                    />
                  ))}
                </span>
              )}
            </div>
            <div className="mt-0.5 truncate text-[10px] text-slate-300">
              {roleLabel}
              {company ? ` · ${company}` : ''}
            </div>
            <div className="mt-1 inline-flex items-center gap-1.5 text-[10px] font-medium text-slate-200">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  avatarState === 'speaking'
                    ? 'animate-pulse bg-emerald-400'
                    : avatarState === 'listening'
                      ? 'animate-pulse bg-brand-400'
                      : avatarState === 'thinking' || avatarState === 'synthesizing'
                        ? 'animate-pulse bg-amber-400'
                        : 'bg-slate-400'
                }`}
              />
              <span>{stateBadgeLabel}</span>
            </div>
          </div>

          {/* Candidate Self-View PiP */}
          <div
            className={`absolute bottom-3 right-3 z-10 h-20 w-28 overflow-hidden rounded-xl border bg-slate-900/90 shadow-md backdrop-blur-md sm:h-24 sm:w-32 ${
              isMicActive
                ? 'border-rose-400/80 ring-2 ring-rose-500/40'
                : 'border-white/15'
            }`}
          >
            {cameraEnabled ? (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="h-full w-full -scale-x-100 object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-gradient-to-br from-slate-800 to-slate-900 text-slate-400">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-700/80 text-slate-200">
                  <User className="h-4 w-4" />
                </div>
                <span className="text-[9px] font-medium text-slate-400">
                  {copy.camOffLabel}
                </span>
              </div>
            )}
            <div className="pointer-events-none absolute inset-x-1.5 bottom-1 flex items-center justify-between gap-1">
              <span className="rounded bg-slate-950/75 px-1.5 py-0.5 text-[9px] font-semibold text-white">
                {copy.youLabel}
              </span>
              {isMicActive && (
                <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-rose-600 text-white">
                  <Mic className="h-2.5 w-2.5" />
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Integrated Live Closed-Caption Bar (never occludes face or PiP) */}
        {captionsEnabled && captionExcerpt && (
          <div className="border-t border-slate-800/90 bg-slate-950/95 px-3.5 py-2 text-center text-xs leading-relaxed text-slate-100">
            <span className="mr-1.5 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-300">
              CC
            </span>
            <span>{captionExcerpt}</span>
          </div>
        )}
      </div>

      {/* Studio Controls & Answer Pacing Card */}
      <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleToggleCamera()}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                cameraEnabled
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              {cameraEnabled ? (
                <Video className="h-3.5 w-3.5" />
              ) : (
                <VideoOff className="h-3.5 w-3.5" />
              )}
              <span>{cameraEnabled ? copy.cameraOff : copy.cameraOn}</span>
            </button>

            <button
              type="button"
              onClick={() => setCaptionsEnabled((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                captionsEnabled
                  ? 'border-brand-300 bg-brand-50 text-brand-700 dark:border-brand-800 dark:bg-brand-950/50 dark:text-brand-300'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              <Captions className="h-3.5 w-3.5" />
              <span>{captionsEnabled ? copy.captionsOn : copy.captionsOff}</span>
            </button>

            <button
              type="button"
              onClick={onToggleSfx}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                sfxEnabled
                  ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-300'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {sfxEnabled ? (
                <Bell className="h-3.5 w-3.5" />
              ) : (
                <BellOff className="h-3.5 w-3.5" />
              )}
              <span>{sfxEnabled ? copy.sfxOn : copy.sfxOff}</span>
            </button>
          </div>
        </div>

        {cameraError && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
            {cameraError}
          </p>
        )}

        {/* Candidate Answer Pacing Meter */}
        <div className="space-y-1.5 rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/50">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300">
              <Timer className="h-3.5 w-3.5 text-brand-500" />
              {copy.answerTimerLabel}
            </span>
            <div className="flex items-center gap-2">
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                {formatDuration(turnAnswerSeconds)}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  pacingLevel === 'concise'
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                    : pacingLevel === 'wrap-up'
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                      : pacingLevel === 'long'
                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                        : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                }`}
              >
                {pacingLabel}
              </span>
            </div>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
            <div
              style={{ width: `${pacingPercent}%` }}
              className={`h-full rounded-full transition-all duration-300 ${
                pacingLevel === 'long'
                  ? 'bg-rose-500'
                  : pacingLevel === 'wrap-up'
                    ? 'bg-amber-500'
                    : 'bg-emerald-500'
              }`}
            />
          </div>
        </div>

        {/* Stage Presence Coaching Micro-Tip */}
        <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
          {stageTip}
        </p>
      </div>
    </div>
  );
}
