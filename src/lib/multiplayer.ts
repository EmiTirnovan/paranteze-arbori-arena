import mqtt, { type MqttClient } from 'mqtt';

export type GamePhase = 'lobby' | 'question' | 'reveal' | 'podium';

export interface PlayerInfo {
  id: string;
  name: string;
  avatar: string;
  score: number;
  streak: number;
  lastPoints: number;
  lastCorrect: boolean | null;
  answeredQuestionIdx: number;
}

export interface RoomState {
  roomCode: string;
  phase: GamePhase;
  questionIds: string[];
  questionIndex: number;
  timeLimitSec: number;
  questionEndsAt: number; // epoch ms
  players: PlayerInfo[];
  /** Number of answers received for current question */
  answeredCount: number;
  /** Option counts for MC reveal [c0, c1, c2, c3] */
  optionCounts: number[];
  /** Number of correct builder answers on reveal */
  builderCorrectCount: number;
  kickedIds: string[];
  updatedAt: number;
}

export type PlayerToHostMsg =
  | { type: 'join'; playerId: string; name: string; avatar: string }
  | {
      type: 'answer';
      playerId: string;
      questionIndex: number;
      optionIndex?: number;
      exprText?: string;
      sentAt: number;
    }
  | { type: 'request-state'; playerId: string };

// Public WSS MQTT brokers (no API keys, works on static GitHub Pages + school Wi-Fi / 4G)
const BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];

const TOPIC_PREFIX = 'paranteze-arbori-xi/v1';

export function topicState(roomCode: string) {
  return `${TOPIC_PREFIX}/${roomCode.toUpperCase()}/state`;
}

export function topicToHost(roomCode: string) {
  return `${TOPIC_PREFIX}/${roomCode.toUpperCase()}/to-host`;
}

export function generateRoomCode(): string {
  // Easy to type on phones, avoids confusing 0/O/1/I
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function getOrCreatePlayerId(): string {
  const key = 'paranteze_arbori_pid';
  let id = sessionStorage.getItem(key);
  if (!id) {
    id = 'p_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
    sessionStorage.setItem(key, id);
  }
  return id;
}

export interface MqttConnection {
  client: MqttClient;
  brokerUrl: string;
  close: () => void;
}

/**
 * Connect to MQTT over WSS with automatic broker fallback if the primary fails within 5s.
 */
export function connectBroker(
  onConnect: (client: MqttClient, brokerUrl: string) => void,
  onStatus: (status: 'connecting' | 'connected' | 'reconnecting' | 'error', detail?: string) => void
): { close: () => void; getClient: () => MqttClient | null } {
  let activeClient: MqttClient | null = null;
  let brokerIdx = 0;
  let closed = false;
  let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

  function tryConnect(idx: number) {
    if (closed) return;
    const url = BROKERS[idx];
    onStatus('connecting', idx === 0 ? 'Se conectează la server...' : 'Încercare server de rezervă...');

    const client = mqtt.connect(url, {
      clientId: 'arb_' + Math.random().toString(36).slice(2, 10),
      clean: true,
      connectTimeout: 6000,
      reconnectPeriod: 2500,
      keepalive: 30,
    });
    activeClient = client;

    fallbackTimer = setTimeout(() => {
      if (!client.connected && !closed && idx + 1 < BROKERS.length) {
        client.end(true);
        brokerIdx = idx + 1;
        tryConnect(brokerIdx);
      }
    }, 5500);

    client.on('connect', () => {
      if (fallbackTimer) clearTimeout(fallbackTimer);
      onStatus('connected');
      onConnect(client, url);
    });

    client.on('reconnect', () => {
      if (!closed) onStatus('reconnecting', 'Reconectare...');
    });

    client.on('error', () => {
      if (!client.connected && !closed && idx + 1 < BROKERS.length) {
        if (fallbackTimer) clearTimeout(fallbackTimer);
        client.end(true);
        brokerIdx = idx + 1;
        tryConnect(brokerIdx);
      }
    });
  }

  tryConnect(0);

  return {
    getClient: () => activeClient,
    close: () => {
      closed = true;
      if (fallbackTimer) clearTimeout(fallbackTimer);
      if (activeClient) {
        activeClient.end(true);
        activeClient = null;
      }
    },
  };
}
