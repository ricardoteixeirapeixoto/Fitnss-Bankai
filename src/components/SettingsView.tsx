import React from 'react';
import { Bell, Bluetooth, BluetoothConnected, Download, Mic, Smartphone, Vibrate, Volume2, Weight } from 'lucide-react';
import { TreadmillBluetoothController } from '../hooks/useTreadmillBluetooth';
import { playZoneTransition, speakCue, unlockAudio, vibrate } from '../lib/audio';
import { AppSettings } from '../types';
import { ThemeSwitcher } from './ThemeSwitcher';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdate: (partial: Partial<AppSettings>) => void;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
  ble: TreadmillBluetoothController;
  onOpenBluetooth: () => void;
  onRequestReminderPermission: () => Promise<boolean>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdate,
  canInstallPwa,
  onInstallPwa,
  ble,
  onOpenBluetooth,
  onRequestReminderPermission,
}) => {
  const handleTestAudio = () => {
    unlockAudio();
    playZoneTransition('sprint', true);
    vibrate([90, 50, 120], true);
    speakCue('Modo Bankai ativado! Áudio e voz prontos para a esteira!', true);
  };

  return (
    <div className="space-y-5 pb-6">
      <div>
        <p className="font-display text-xs font-bold uppercase tracking-[0.22em]" style={{ color: 'var(--accent)' }}>
          Personalização
        </p>
        <h2 className="font-display text-2xl font-bold tracking-tight">Ajustes & Tema</h2>
      </div>

      {/* Theme Switcher */}
      <section className="space-y-2.5">
        <h3 className="font-display text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
          Estilo Visual Dinâmico
        </h3>
        <ThemeSwitcher value={settings.theme} onChange={(theme) => onUpdate({ theme })} />
      </section>

      {/* Audio / Voice / Vibration */}
      <section className="hud-card p-4 space-y-3">
        <h3 className="font-display text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
          Feedback na Esteira
        </h3>

        <ToggleRow
          icon={<Volume2 className="h-4 w-4" />}
          title="Bipes de Contagem (3-2-1)"
          subtitle="Alertas sonoros de transição de zona"
          checked={settings.soundEnabled}
          onToggle={() => onUpdate({ soundEnabled: !settings.soundEnabled })}
        />
        <ToggleRow
          icon={<Mic className="h-4 w-4" />}
          title="Guia por Voz (PT-BR)"
          subtitle="Fala o próximo bloco, velocidade e rampa"
          checked={settings.voiceEnabled}
          onToggle={() => onUpdate({ voiceEnabled: !settings.voiceEnabled })}
        />
        <ToggleRow
          icon={<Vibrate className="h-4 w-4" />}
          title="Vibração Háptica"
          subtitle="Vibra no celular nas trocas de tiro"
          checked={settings.vibrationEnabled}
          onToggle={() => onUpdate({ vibrationEnabled: !settings.vibrationEnabled })}
        />

        <button
          type="button"
          onClick={handleTestAudio}
          className="mt-1 flex h-11 w-full items-center justify-center rounded-xl border border-white/12 bg-white/6 font-display text-xs font-bold uppercase tracking-wider hover:border-[var(--accent)] cursor-pointer transition"
        >
          Testar Áudio, Voz & Vibração
        </button>
      </section>

      {/* Smart alerts */}
      <section className="hud-card p-4 space-y-3">
        <h3 className="font-display text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
          Alertas inteligentes
        </h3>
        <ToggleRow
          icon={<Bell className="h-4 w-4" />}
          title="Hidratação"
          subtitle="Lembrete periódico para beber água durante treinos longos"
          checked={settings.hydrationAlerts !== false}
          onToggle={() => onUpdate({ hydrationAlerts: settings.hydrationAlerts === false })}
        />
        <ToggleRow
          icon={<Bell className="h-4 w-4" />}
          title="Pausas recomendadas"
          subtitle="Sugere pausa após sessões prolongadas"
          checked={settings.pauseAlerts !== false}
          onToggle={() => onUpdate({ pauseAlerts: settings.pauseAlerts === false })}
        />
        <ToggleRow
          icon={<Bell className="h-4 w-4" />}
          title="Manutenção do equipamento"
          subtitle="Lembretes mensais para revisar esteira e superfície"
          checked={settings.maintenanceAlerts !== false}
          onToggle={() => onUpdate({ maintenanceAlerts: settings.maintenanceAlerts === false })}
        />
      </section>

      {/* Bluetooth FTMS Card */}
      <section className="hud-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{
                background:
                  ble.status === 'connected'
                    ? 'linear-gradient(135deg, #00F0FF, #10F5A0)'
                    : 'rgba(255,255,255,0.08)',
                color: ble.status === 'connected' ? '#05060F' : 'var(--accent)',
              }}
            >
              {ble.status === 'connected' ? (
                <BluetoothConnected className="h-5 w-5" />
              ) : (
                <Bluetooth className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold">Esteira Bluetooth (FTMS)</p>
              <p
                className="truncate text-xs"
                style={{ color: ble.status === 'connected' ? '#10F5A0' : 'var(--text-secondary)' }}
              >
                {ble.status === 'connected'
                  ? `Conectada: ${ble.deviceName}`
                  : 'Pareie para velocidade, rampa e pulso ao vivo.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenBluetooth}
            className="shrink-0 rounded-xl px-3.5 py-2 font-display text-xs font-bold uppercase tracking-wider cursor-pointer"
            style={{
              background: ble.status === 'connected' ? 'rgba(255,255,255,0.08)' : 'var(--accent)',
              color: ble.status === 'connected' ? 'var(--text-primary)' : 'var(--accent-contrast)',
            }}
          >
            {ble.status === 'connected' ? 'Gerenciar' : 'Conectar'}
          </button>
        </div>

        <ToggleRow
          icon={<Bluetooth className="h-4 w-4" />}
          title="Controle Remoto FTMS"
          subtitle="Envia velocidade e rampa automaticamente para a esteira"
          checked={settings.bleRemoteControl}
          onToggle={() => onUpdate({ bleRemoteControl: !settings.bleRemoteControl })}
        />
      </section>

      {/* Body Weight for ACSM Kcal */}
      <section className="hud-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Weight className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            <span className="font-display text-sm font-bold">Seu Peso (para kcal)</span>
          </div>
          <span className="font-mono-num text-base font-extrabold" style={{ color: 'var(--accent)' }}>
            {settings.weightKg} kg
          </span>
        </div>
        <input
          type="range"
          min={40}
          max={150}
          step={1}
          value={settings.weightKg}
          onChange={(e) => onUpdate({ weightKg: Number(e.target.value) })}
          className="w-full"
        />
      </section>

      {/* Training Reminder */}
      <section className="hud-card p-4 space-y-3">
        <ToggleRow
          icon={<Bell className="h-4 w-4" />}
          title="Lembrete de treino"
          subtitle="Aviso diário enquanto o app está aberto ou instalado"
          checked={Boolean(settings.reminderEnabled)}
          onToggle={async () => {
            if (settings.reminderEnabled) {
              onUpdate({ reminderEnabled: false });
              return;
            }
            const allowed = await onRequestReminderPermission();
            if (allowed) onUpdate({ reminderEnabled: true });
          }}
        />
        {settings.reminderEnabled && (
          <label className="flex items-center justify-between rounded-xl bg-black/30 px-3 py-2.5">
            <span className="text-sm font-semibold">Horário do lembrete</span>
            <input
              type="time"
              value={settings.reminderTime ?? '18:00'}
              onChange={(event) => onUpdate({ reminderTime: event.target.value })}
              className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 font-mono-num text-sm outline-none"
              style={{ colorScheme: 'dark' }}
            />
          </label>
        )}
        <p className="text-[10px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          Como lembrete local no navegador, ele é mostrado uma vez por dia no horário escolhido. Para funcionar em segundo plano em qualquer momento, instale o app e mantenha o navegador ativo.
        </p>
      </section>

      {/* Privacy */}
      <section className="hud-card p-4 space-y-2">
        <h3 className="font-display text-sm font-bold">Privacidade dos dados</h3>
        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          Histórico, preferências e equipamentos ficam armazenados localmente neste dispositivo. Nenhum dado de treino é enviado a servidores por esta aplicação PWA.
        </p>
      </section>

      {/* PWA Install Card */}
      <section className="hud-card-strong hud-slash p-4 space-y-3">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-xl"
            style={{ background: 'var(--accent)', color: 'var(--accent-contrast)' }}
          >
            <Smartphone className="h-5 w-5" />
          </div>
          <div>
            <p className="font-display text-sm font-bold">Instalar como App (PWA)</p>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Funciona offline e em tela cheia na academia.
            </p>
          </div>
        </div>

        {canInstallPwa ? (
          <button
            type="button"
            onClick={onInstallPwa}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl font-display text-sm font-bold uppercase tracking-wider cursor-pointer"
            style={{
              background: 'linear-gradient(135deg, var(--accent), var(--accent-2))',
              color: 'var(--accent-contrast)',
            }}
          >
            <Download className="h-4 w-4" /> Instalar Agora
          </button>
        ) : (
          <p className="rounded-xl bg-black/30 p-3 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            No <strong>Android (Chrome)</strong>: toque no menu (⋮) → <em>Adicionar à tela inicial</em>.<br />
            No <strong>iPhone (Safari)</strong>: toque em <em>Compartilhar</em> → <em>Adicionar à Tela de Início</em>.
          </p>
        )}
      </section>
    </div>
  );
};

const ToggleRow: React.FC<{
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  checked: boolean;
  onToggle: () => void;
}> = ({ icon, title, subtitle, checked, onToggle }) => (
  <button
    type="button"
    onClick={onToggle}
    className="flex w-full items-center justify-between gap-3 rounded-xl bg-white/4 px-3 py-2.5 text-left hover:bg-white/8 transition cursor-pointer"
  >
    <div className="flex items-center gap-3 min-w-0">
      <span style={{ color: checked ? 'var(--accent)' : 'var(--text-muted)' }}>{icon}</span>
      <div className="min-w-0">
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>{subtitle}</p>
      </div>
    </div>
    <span
      className="relative h-6 w-11 shrink-0 rounded-full transition-colors"
      style={{ background: checked ? 'var(--accent)' : 'rgba(255,255,255,0.16)' }}
    >
      <span
        className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </span>
  </button>
);
