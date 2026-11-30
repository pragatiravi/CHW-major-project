import { useState, useEffect, useCallback } from 'react';
import { 
  X, 
  RefreshCw, 
  WifiOff, 
  HardDrive, 
  Download, 
  Upload, 
  CheckCircle2, 
  Clock, 
  AlertTriangle, 
  Check, 
  ArrowRight,
  Database
} from 'lucide-react';
import { useToast } from '../shared/ToastContainer';
import { 
  getPendingSyncQueue, 
  getUnresolvedConflicts, 
  resolveConflict 
} from '../../lib/db/dexieDb';
import { useLanguage } from '../shared/LanguageContext';
import { formatLocalizedTime } from '../../utils/localeFormat';

export default function OfflineSyncQueueModal({
  onClose,
  syncLogs = [],
  onSyncOfflineData,
  patients = [],
  onRestoreBackup
}) {
  const { t, language } = useLanguage();
  const { toastSuccess, toastError } = useToast();
  const [dexieQueue, setDexieQueue] = useState([]);
  const [conflicts, setConflicts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [queueItems, conflictItems] = await Promise.all([
        getPendingSyncQueue(),
        getUnresolvedConflicts()
      ]);
      setDexieQueue(queueItems || []);
      setConflicts(conflictItems || []);
    } catch (err) {
      console.warn('Could not read Dexie queue/conflicts:', err);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      getPendingSyncQueue(),
      getUnresolvedConflicts()
    ]).then(([queueItems, conflictItems]) => {
      if (active) {
        setDexieQueue(queueItems || []);
        setConflicts(conflictItems || []);
        setLoading(false);
      }
    }).catch((err) => {
      console.warn('Could not read Dexie queue/conflicts:', err);
      if (active) setLoading(false);
    });

    return () => { active = false; };
  }, []);

  const handleSyncAll = async () => {
    try {
      setIsSyncing(true);
      if (onSyncOfflineData) {
        await onSyncOfflineData();
      }
      await loadData();
    } catch (err) {
      toastError(t('syncFailedToast').replace('{msg}', err.message || t('networkError')));
    } finally {
      setIsSyncing(false);
    }
  };

  const handleResolveConflict = async (conflictId, chosenSource) => {
    try {
      await resolveConflict(conflictId, chosenSource);
      toastSuccess(t('syncConflictResolvedToast').replace('{source}', chosenSource === 'local' ? t('syncLocalSource') : t('syncRemoteSource')));
      await loadData();
    } catch (err) {
      toastError(t('syncConflictResolveFailed').replace('{msg}', err.message));
    }
  };

  const handleExportBackup = () => {
    const backupData = JSON.stringify({ 
      patients, 
      syncLogs, 
      pendingQueue: dexieQueue, 
      timestamp: new Date().toISOString() 
    }, null, 2);
    const blob = new Blob([backupData], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `chw_toolkit_backup_${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    toastSuccess(t('syncBackupExportedToast'));
  };

  const handleRestoreFile = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const json = JSON.parse(event.target.result);
        if (json.patients && Array.isArray(json.patients)) {
          onRestoreBackup(json.patients);
          toastSuccess(t('syncRestoredToast').replace('{count}', json.patients.length));
          onClose();
        } else {
          toastError(t('syncInvalidBackupToast'));
        }
      } catch {
        toastError(t('syncParseFailedToast'));
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div 
        className="card-box w-full max-w-3xl max-h-[88vh] bg-white rounded-2xl shadow-2xl p-0 flex flex-col overflow-hidden" 
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex justify-between items-center px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center">
              <HardDrive size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">{t('syncHubTitle')}</h2>
              <p className="text-2xs text-slate-500">{t('syncHubSubtitle')}</p>
            </div>
          </div>
          <button type="button" className="btn-icon-xs" onClick={onClose} aria-label={t('syncCloseAria')}><X size={16} /></button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Top Sync Action Card */}
          <div className="p-4 rounded-xl border border-sky-200 bg-sky-50 flex justify-between items-center flex-wrap gap-3">
            <div>
              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <WifiOff size={16} className="text-sky-700" /> {t('syncPendingTitle')}
              </h4>
              <p className="text-xs text-slate-600 mt-0.5">
                {t('syncPendingCount').replace('{count}', dexieQueue.length)}
              </p>
            </div>
            <button 
              type="button"
              className="btn btn-primary text-xs font-bold flex items-center gap-1.5"
              onClick={handleSyncAll}
              disabled={isSyncing || dexieQueue.length === 0}
            >
              <RefreshCw size={14} className={isSyncing ? 'animate-spin' : ''} /> 
              {isSyncing ? t('syncingBtn') : t('syncAllBtn').replace('{count}', dexieQueue.length)}
            </button>
          </div>

          {/* CONFLICT RESOLUTION SECTION */}
          {conflicts.length > 0 && (
            <div className="p-4 rounded-xl border border-amber-300 bg-amber-50 space-y-3">
              <div className="flex items-center gap-2 text-amber-900 font-bold text-xs uppercase tracking-wider">
                <AlertTriangle size={16} className="text-amber-600" />
                <span>{t('syncConflictsTitle').replace('{count}', conflicts.length)}</span>
              </div>
              <p className="text-xs text-amber-800">
                {t('syncConflictsDesc')}
              </p>

              <div className="space-y-3">
                {conflicts.map((conflict) => {
                  const local = conflict.local_record || {};
                  const remote = conflict.remote_record || {};
                  return (
                    <div key={conflict.id} className="p-3 bg-white rounded-lg border border-amber-200 space-y-2 text-xs">
                      <div className="flex justify-between items-center">
                        <span className="font-bold text-slate-900 font-mono">
                          {conflict.entity.toUpperCase()} ID: {conflict.entity_id}
                        </span>
                        <span className="text-2xs text-amber-700 font-medium">
                          {t('syncDetectedLabel')}: {formatLocalizedTime(conflict.detected_at, language)}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-2xs">
                        <div className="p-2 bg-slate-50 rounded border border-slate-200">
                          <strong className="text-sky-700 block mb-1">{t('syncLocalRecordTitle')}</strong>
                          <div className="text-slate-600 font-mono">
                            {t('nameLabel')}: {local.name || t('naLabel')}<br/>
                            {t('bpShortLabel')}: {local.systolic || '-'}/{local.diastolic || '-'} mmHg<br/>
                            {t('sugarShortLabel')}: {local.glucose || '-'} mg/dL<br/>
                            {t('updatedLabel')}: {local.updated_at ? formatLocalizedTime(local.updated_at, language) : t('naLabel')}
                          </div>
                        </div>

                        <div className="p-2 bg-slate-50 rounded border border-slate-200">
                          <strong className="text-indigo-700 block mb-1">{t('syncRemoteRecordTitle')}</strong>
                          <div className="text-slate-600 font-mono">
                            {t('nameLabel')}: {remote.name || t('naLabel')}<br/>
                            {t('bpShortLabel')}: {remote.systolic || '-'}/{remote.diastolic || '-'} mmHg<br/>
                            {t('sugarShortLabel')}: {remote.glucose || '-'} mg/dL<br/>
                            {t('updatedLabel')}: {remote.updated_at ? formatLocalizedTime(remote.updated_at, language) : t('naLabel')}
                          </div>
                        </div>
                      </div>

                      <div className="flex justify-end gap-2 pt-1 flex-wrap">
                        <button 
                          type="button"
                          className="btn btn-secondary text-xs font-bold text-sky-700"
                          onClick={() => handleResolveConflict(conflict.id, 'local')}
                        >
                          <Check size={14} /> {t('syncKeepLocalBtn')}
                        </button>
                        <button 
                          type="button"
                          className="btn btn-primary text-xs font-bold"
                          onClick={() => handleResolveConflict(conflict.id, 'remote')}
                        >
                          <ArrowRight size={14} /> {t('syncAcceptRemoteBtn')}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Outbox Queued Mutations */}
          <div className="space-y-2">
            <span className="metric-label text-2xs uppercase block">{t('syncQueueLabel').replace('{count}', dexieQueue.length)}</span>
            {loading ? (
              <div className="py-4 text-center text-slate-400 text-xs">{t('syncCheckingStore')}</div>
            ) : dexieQueue.length > 0 ? (
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {dexieQueue.map((item) => (
                  <div key={item.id} className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex justify-between items-center text-xs">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="badge badge-primary text-3xs font-mono uppercase">{item.operation}</span>
                        <strong className="text-slate-900">{item.entity}</strong>
                        <span className="text-2xs text-slate-500 font-mono">({item.entity_id})</span>
                      </div>
                      {item.last_error && (
                        <div className="text-2xs text-rose-600 mt-1 flex items-center gap-1">
                          <AlertTriangle size={11} /> {t('syncAttemptLabel').replace('{n}', item.attempts)}: {item.last_error}
                        </div>
                      )}
                    </div>
                    <span className="badge badge-risk-moderate text-3xs flex items-center gap-1">
                      <Clock size={11} /> {item.status === 'failed' ? t('syncBackoffRetry') : t('syncPendingBadge')}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-4 text-center text-slate-500 text-xs flex items-center justify-center gap-2 bg-slate-50 rounded-lg border border-slate-200">
                <CheckCircle2 size={16} className="text-emerald-500" />
                <span>{t('syncAllSyncedDesc')}</span>
              </div>
            )}
          </div>

          {/* Backup & Restore Section */}
          <div className="grid-2-col gap-4 pt-3 border-t border-slate-200">
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
              <strong className="text-xs text-slate-900 block flex items-center gap-1.5">
                <Download size={14} className="text-sky-600" /> {t('syncExportBackupTitle')}
              </strong>
              <p className="text-2xs text-slate-500">{t('syncExportBackupDesc')}</p>
              <button type="button" className="btn btn-secondary text-xs" onClick={handleExportBackup}>
                <Download size={14} /> {t('syncDownloadBackupBtn')}
              </button>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
              <strong className="text-xs text-slate-900 block flex items-center gap-1.5">
                <Upload size={14} className="text-indigo-600" /> {t('syncRestoreBackupTitle')}
              </strong>
              <p className="text-2xs text-slate-500">{t('syncRestoreBackupDesc')}</p>
              <label className="btn btn-secondary text-xs inline-flex items-center gap-1.5 cursor-pointer">
                <Upload size={14} /> {t('syncSelectBackupBtn')}
                <input type="file" accept=".json" onChange={handleRestoreFile} style={{ display: 'none' }} />
              </label>
            </div>
          </div>

          {/* Recent Sync Audit History */}
          <div className="space-y-2 pt-3 border-t border-slate-200">
            <span className="metric-label text-2xs uppercase block">{t('syncRecentHistoryTitle')}</span>
            <div className="space-y-1.5">
              {syncLogs.slice(0, 4).map((log) => (
                <div key={log.id} className="p-2.5 rounded bg-slate-50 border border-slate-200 flex justify-between items-center text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-2xs text-sky-700 font-bold">{log.id}</span>
                    <span className="text-slate-900 font-medium">{log.type}</span>
                  </div>
                  <div className="text-2xs text-slate-500">
                    {t('syncRecordsCount').replace('{count}', log.count)} • {log.timestamp}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex justify-between items-center">
          <span className="text-2xs text-slate-500 flex items-center gap-1">
            <Database size={12} className="text-sky-600" /> {t('syncDeviceProtected')}
          </span>
          <button type="button" className="btn btn-secondary text-xs" onClick={onClose}>{t('closeBtn')}</button>
        </div>
      </div>
    </div>
  );
}
