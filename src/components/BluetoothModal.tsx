import React from 'react';
import {
  Activity,
  Bluetooth,
  BluetoothConnected,
  BluetoothSearching,
  Heart,
  Info,
  ShieldAlert,
  Sliders,
  X,
} from 'lucide-react';
import { TreadmillBluetoothController } from '../hooks/useTreadmillBluetooth';

interface BluetoothModalProps {
  ble: TreadmillBluetoothController;
  remoteControlEnabled: boolean;
  onToggleRemoteControl: (enabled: boolean) => void;
  onClose: () => void;
}

export const BluetoothModal: React.FC<BluetoothModalProps> = ({
  ble,
  remoteControlEnabled,
  onToggleRemoteControl,
  onClose,
}) => {
  const isConnected = ble.status === 'connected';
  const isConnecting = ble.status === 'connecting';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="hud-card-strong hud-slash w-full max-w-md max-h-[90dvh] overflow-y-auto p-5 space-y-4 animate-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className="flex h-11 w-11 items-center justify-center rounded-2xl"
              style={{
                background: isConnected
                  ? 'linear-gradient(135deg, #00F0FF, #10F5A0)'
                  : 'rgba(255,255,255,0.08)',
                color: isConnected ? '#05060F' : 'var(--accent)',
              }}
            >
              {isConnected ? (
                <BluetoothConnected className="h-5 w-5" />
              ) : isConnecting ? (
                <BluetoothSearching className="h-5 w-5 animate-pulse" />
              ) : (
                <Bluetooth className="h-5 w-5" />
              )}
            </div>
            <div>
              <h3 className="font-display text-lg font-bold leading-tight">
                Esteira Bluetooth (FTMS / FitShow)
              </h3>
              <p className="text-xs" style={{ color: isConnected ? '#10F5A0' : 'var(--text-secondary)' }}>
                {isConnected
                  ? `Conectada (${ble.protocol === 'fitshow' ? 'FitShow' : ble.protocol === 'ftms' ? 'FTMS' : 'HR'}): ${ble.deviceName}`
                  : isConnecting
                    ? 'Aguardando emparelhamento...'
                    : 'Auto-detecta FTMS e FitShow (Northmarch)'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/6 hover:bg-white/12 cursor-pointer"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Browser Support Warning */}
        {!ble.supported && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-xs text-amber-200">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Seu navegador atual não suporta Web Bluetooth. Use{' '}
              <strong>Chrome ou Edge</strong> (Android, Windows ou macOS). No{' '}
              <strong>iPhone</strong>, use o navegador <strong>Bluefy</strong>.
            </p>
          </div>
        )}

        {/* Error Banner */}
        {ble.error && (
          <div className="rounded-xl border border-red-400/35 bg-red-500/12 p-3 text-xs text-red-200 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <p className="leading-relaxed">{ble.error}</p>
              <button
                type="button"
                onClick={ble.clearError}
                className="shrink-0 opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            {ble.discoveredServices.length > 0 && (
              <div className="rounded-lg bg-black/35 p-2 font-mono-num text-[10px] text-white/75 break-all">
                Serviços: {ble.discoveredServices.join(', ')}
              </div>
            )}
          </div>
        )}

        {/* Connected Live Telemetry Preview */}
        {isConnected && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-black/35 p-2.5 text-center border border-white/8">
                <p className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  Velocidade
                </p>
                <p className="font-mono-num text-lg font-extrabold text-[#00F0FF]">
                  {ble.telemetry?.speedKmh !== undefined ? ble.telemetry.speedKmh.toFixed(1) : '--'}
                </p>
                <p className="text-[9px]" style={{ color: 'var(--text-muted)' }}>km/h</p>
              </div>
              <div className="rounded-xl bg-black/35 p-2.5 text-center border border-white/8">
                <p className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  Rampa
                </p>
                <p className="font-mono-num text-lg font-extrabold">
                  {ble.telemetry?.inclinePct !== undefined ? `${ble.telemetry.inclinePct.toFixed(1)}%` : '--'}
                </p>
                <p className="text-[9px]" style={{ color: 'var(--text-muted)' }}>inclinação</p>
              </div>
              <div className="rounded-xl bg-black/35 p-2.5 text-center border border-white/8">
                <p className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  Pulso
                </p>
                <p className="font-mono-num text-lg font-extrabold text-[#FF2A4B] inline-flex items-center gap-1">
                  <Heart className="h-3.5 w-3.5 fill-current" />
                  {ble.telemetry?.heartRateBpm ?? '--'}
                </p>
                <p className="text-[9px]" style={{ color: 'var(--text-muted)' }}>bpm</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#10F5A0]/12 px-2.5 py-1 text-[#10F5A0] border border-[#10F5A0]/30">
                <Activity className="h-3 w-3" /> Telemetria ao vivo
              </span>
              {ble.hasControl && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#00F0FF]/12 px-2.5 py-1 text-[#00F0FF] border border-[#00F0FF]/30">
                  <Sliders className="h-3 w-3" /> Canal de controle disponível
                </span>
              )}
              {ble.hasHeartRate && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/12 px-2.5 py-1 text-rose-300 border border-rose-500/30">
                  <Heart className="h-3 w-3" /> Sensor cardíaco ativo
                </span>
              )}
            </div>

            {/* Remote Control Toggle */}
            <button
              type="button"
              onClick={() => onToggleRemoteControl(!remoteControlEnabled)}
              disabled={!ble.hasControl}
              className="flex w-full items-center justify-between gap-3 rounded-xl bg-white/5 px-3.5 py-3 text-left transition hover:bg-white/8 disabled:opacity-45 cursor-pointer"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold">Controle Remoto da Esteira</p>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Envia velocidade e rampa automaticamente nas trocas de bloco e nos botões +/-.
                </p>
              </div>
              <span
                className="relative h-6 w-11 shrink-0 rounded-full transition-colors"
                style={{ background: remoteControlEnabled && ble.hasControl ? 'var(--accent)' : 'rgba(255,255,255,0.16)' }}
              >
                <span
                  className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-transform ${
                    remoteControlEnabled && ble.hasControl ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </span>
            </button>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-col gap-2">
          {!isConnected ? (
            <>
              <button
                type="button"
                disabled={!ble.supported || isConnecting}
                onClick={() => ble.connect('auto')}
                className="hud-slash flex h-13 w-full items-center justify-center gap-2 rounded-2xl font-display text-sm font-bold uppercase tracking-wider disabled:opacity-45 cursor-pointer transition-transform active:scale-[0.98]"
                style={{
                  background: 'linear-gradient(135deg, #00F0FF, #10F5A0)',
                  color: '#05060F',
                }}
              >
                <Bluetooth className="h-4 w-4" />
                {isConnecting ? 'Buscando esteira...' : 'Conectar Esteira (FTMS / FitShow)'}
              </button>
              <button
                type="button"
                disabled={!ble.supported || isConnecting}
                onClick={() => ble.connect('all')}
                className="hud-card flex h-11 w-full items-center justify-center gap-2 rounded-xl font-display text-xs font-bold uppercase tracking-wider disabled:opacity-45 cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
              >
                Não apareceu? Buscar todos os dispositivos BLE
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={ble.disconnect}
              className="flex h-12 w-full items-center justify-center rounded-xl border border-red-500/40 bg-red-500/12 font-display text-xs font-bold uppercase tracking-wider text-red-300 hover:bg-red-500/20 cursor-pointer"
            >
              Desconectar Esteira
            </button>
          )}
        </div>

        {/* Helpful Tip */}
        <div className="flex items-start gap-2 rounded-xl bg-black/30 p-3 text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          <Info className="h-4 w-4 shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
          <p>
            Calibrado para <strong>Northmarch M3</strong> (<strong>1–16 km/h • Inclinação 0–12</strong>). Ligue a esteira com a <strong>chave de segurança</strong> e <strong>feche o app FitShow / Kinomap</strong> antes de conectar. O app tenta <strong>FTMS (0x1826)</strong> e <strong>FitShow (0xFFF0)</strong> automaticamente.
          </p>
        </div>
      </div>
    </div>
  );
};
