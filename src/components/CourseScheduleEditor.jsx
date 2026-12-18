import {
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';

import { FiCalendar, FiEdit2 } from 'react-icons/fi';

import { api } from '../services/api';

import styles from './CourseScheduleEditor.module.css';

const formatDate = (value) => {
  if (!value) return 'Sin configurar';

  const date = new Date(`${value}T12:00:00-05:00`);

  if (!Number.isFinite(date.getTime())) {
    return 'Fecha no válida';
  }

  return new Intl.DateTimeFormat('es-EC', {
    timeZone: 'America/Guayaquil',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
};

const CourseScheduleEditor = ({ courseId }) => {
  const [schedule, setSchedule] = useState(null);

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);

  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [retry, setRetry] = useState(0);

  const savingRef = useRef(false);

  const startId = useId();
  const endId = useId();
  const helpId = useId();

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    setLoading(true);
    setSchedule(null);
    setEditing(false);
    setError('');
    setMessage('');

    const load = async () => {
      try {
        const data = await api.get(
          `/courses/${courseId}/schedule`,
          {
            signal: controller.signal,
            cache: 'no-store',
          }
        );

        if (!active) return;

        setSchedule(data);
        setStartDate(data.start_date || '');
        setEndDate(data.end_date || '');
      } catch (requestError) {
        if (active) {
          setError(
            requestError.message ||
              'No se pudieron consultar las fechas.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    load();

    return () => {
      active = false;
      controller.abort();
    };
  }, [courseId, retry]);

  const openEditor = () => {
    setStartDate(schedule?.start_date || '');
    setEndDate(schedule?.end_date || '');
    setError('');
    setMessage('');
    setEditing(true);
  };

  const cancelEditing = () => {
    if (savingRef.current) return;

    setEditing(false);
    setError('');
    setMessage('');
  };

  const saveSchedule = async (event) => {
    event.preventDefault();

    if (savingRef.current) return;

    setError('');
    setMessage('');

    if (!startDate || !endDate) {
      setError('Selecciona las dos fechas.');
      return;
    }

    if (endDate < startDate) {
      setError(
        'La finalización no puede ser anterior al inicio.'
      );
      return;
    }

    savingRef.current = true;
    setSaving(true);

    try {
      const data = await api.put(
        `/courses/${courseId}/schedule`,
        {
          start_date: startDate,
          end_date: endDate,
        }
      );

      setSchedule(data);
      setEditing(false);
      setMessage('Fechas actualizadas.');
    } catch (requestError) {
      setError(
        requestError.message ||
          'No se pudieron guardar las fechas.'
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className={styles.box} aria-busy="true">
        <span className={styles.loading} role="status">
          Consultando fechas…
        </span>
      </div>
    );
  }

  if (!schedule) {
    return (
      <div className={styles.box}>
        <div className={styles.error} role="alert">
          {error || 'No se pudieron cargar las fechas.'}
        </div>

        <button
          type="button"
          className={styles.editButton}
          onClick={() => setRetry((value) => value + 1)}
        >
          Reintentar
        </button>
      </div>
    );
  }

  return (
    <section
      className={styles.box}
      aria-label="Fechas del curso"
    >
      <div className={styles.heading}>
        <span className={styles.title}>
          <FiCalendar aria-hidden="true" />
          Fechas del curso
        </span>

        {!editing && (
          <button
            type="button"
            className={styles.editButton}
            onClick={openEditor}
          >
            <FiEdit2 aria-hidden="true" />
            {schedule.start_date ? 'Modificar' : 'Configurar'}
          </button>
        )}
      </div>

      {error && (
        <div className={styles.error} role="alert">
          {error}
        </div>
      )}

      {message && (
        <div className={styles.success} role="status">
          {message}
        </div>
      )}

      {editing ? (
        <form onSubmit={saveSchedule} aria-busy={saving}>
          <fieldset
            className={styles.fieldset}
            disabled={saving}
          >
            <div className={styles.dates}>
              <label htmlFor={startId}>
                Inicio

                <input
                  id={startId}
                  type="date"
                  min="1000-01-01"
                  max={endDate || '9999-12-31'}
                  value={startDate}
                  onChange={(event) =>
                    setStartDate(event.target.value)
                  }
                  aria-describedby={helpId}
                  required
                />
              </label>

              <label htmlFor={endId}>
                Finalización

                <input
                  id={endId}
                  type="date"
                  min={startDate || '1000-01-01'}
                  max="9999-12-31"
                  value={endDate}
                  onChange={(event) =>
                    setEndDate(event.target.value)
                  }
                  aria-describedby={helpId}
                  required
                />
              </label>
            </div>

            <p id={helpId} className={styles.help}>
              Hora de Ecuador. Incluye todo el día de finalización.
            </p>

            <div className={styles.actions}>
              <button
                type="submit"
                className={styles.saveButton}
              >
                {saving ? 'Guardando…' : 'Guardar fechas'}
              </button>

              <button
                type="button"
                className={styles.cancelButton}
                onClick={cancelEditing}
              >
                Cancelar
              </button>
            </div>
          </fieldset>
        </form>
      ) : (
        <div className={styles.summary}>
          <div>
            <span>Inicio</span>
            <strong>{formatDate(schedule.start_date)}</strong>
          </div>

          <div>
            <span>Finalización</span>
            <strong>{formatDate(schedule.end_date)}</strong>
          </div>
        </div>
      )}
    </section>
  );
};

export default CourseScheduleEditor;