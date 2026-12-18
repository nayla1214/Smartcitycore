import {
  useEffect,
  useRef,
  useState,
} from 'react';

import { FiCalendar } from 'react-icons/fi';

import { api } from '../services/api';

import styles from './CourseAvailability.module.css';

const dateFormatter = new Intl.DateTimeFormat('es-EC', {
  timeZone: 'America/Guayaquil',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const dayFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Guayaquil',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const formatDate = (value) => {
  if (!value) return 'Sin configurar';

  const date = new Date(`${value}T12:00:00-05:00`);

  return Number.isFinite(date.getTime())
    ? dateFormatter.format(date)
    : 'Fecha no válida';
};

const prepareSchedule = (data) => {
  if (
    typeof data?.canAccess !== 'boolean' ||
    !Number.isFinite(Date.parse(data.serverNow))
  ) {
    throw new Error(
      'No se recibió una disponibilidad válida del curso.'
    );
  }

  return {
    ...data,
    receivedAt: performance.now(),
  };
};

const getAvailability = (schedule) => {
  if (!schedule) {
    return {
      canAccess: false,
      state: 'loading',
      label: 'Consultando fechas…',
    };
  }

  if (
    schedule.state === 'inactive' ||
    schedule.state === 'invalid'
  ) {
    return schedule;
  }

  if (!schedule.start_date && !schedule.end_date) {
    return schedule;
  }

  // Utiliza la hora recibida del servidor y el tiempo
  // transcurrido, en lugar del reloj del participante.
  const serverTime =
    Date.parse(schedule.serverNow) +
    Math.max(0, performance.now() - schedule.receivedAt);

  const parts = dayFormatter.formatToParts(
    new Date(serverTime)
  );

  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value])
  );

  const today =
    `${values.year}-${values.month}-${values.day}`;

  if (today < schedule.start_date) {
    return {
      state: 'upcoming',
      label: 'Próximamente',
      canAccess: false,
    };
  }

  if (today > schedule.end_date) {
    return {
      state: 'finished',
      label: 'Finalizado',
      canAccess: false,
    };
  }

  return {
    state: 'available',
    label: 'Disponible',
    canAccess: true,
  };
};

const CourseAvailability = ({
  courseId,
  hasStarted,
  hasModules,
  checkingStarted,
  startedError,
  onEnter,
}) => {
  const [schedule, setSchedule] = useState(null);
  const [error, setError] = useState('');
  const [entering, setEntering] = useState(false);
  const [, setTick] = useState(0);

  const enteringRef = useRef(false);

  useEffect(() => {
    let active = true;
    let requestNumber = 0;

    const controller = new AbortController();

    setSchedule(null);
    setError('');

    const refresh = async () => {
      const currentRequest = ++requestNumber;

      try {
        const data = await api.get(
          `/courses/${courseId}/schedule`,
          {
            signal: controller.signal,
            cache: 'no-store',
          }
        );

        const prepared = prepareSchedule(data);

        if (active && currentRequest === requestNumber) {
          setSchedule(prepared);
          setError('');
        }
      } catch (requestError) {
        if (active && currentRequest === requestNumber) {
          setError(
            requestError.message ||
              'No se pudieron consultar las fechas.'
          );
        }
      }
    };

    refresh();

    const refreshTimer = window.setInterval(
      refresh,
      30000
    );

    const clockTimer = window.setInterval(() => {
      setTick((value) => value + 1);
    }, 1000);

    window.addEventListener('focus', refresh);

    return () => {
      active = false;
      controller.abort();

      window.clearInterval(refreshTimer);
      window.clearInterval(clockTimer);

      window.removeEventListener('focus', refresh);
    };
  }, [courseId]);

  const availability = getAvailability(schedule);

  const enrollmentBlocked =
    !hasStarted &&
    (
      checkingStarted ||
      Boolean(startedError)
    );

  const handleEnter = async (event) => {
    if (
      enteringRef.current ||
      !hasModules ||
      enrollmentBlocked ||
      !availability.canAccess ||
      error
    ) {
      return;
    }

    // Conserva el botón para el diálogo inicial del curso.
    const trigger = event.currentTarget;

    enteringRef.current = true;
    setEntering(true);

    try {
      // Comprueba nuevamente por si el tutor cambió
      // las fechas mientras la tarjeta estaba abierta.
      const data = await api.get(
        `/courses/${courseId}/schedule`,
        { cache: 'no-store' }
      );

      const prepared = prepareSchedule(data);

      setSchedule(prepared);
      setError('');

      if (!getAvailability(prepared).canAccess) return;

      onEnter({ currentTarget: trigger });
    } catch (requestError) {
      setError(
        requestError.message ||
          'No se pudo comprobar el acceso al curso.'
      );
    } finally {
      enteringRef.current = false;
      setEntering(false);
    }
  };

  const buttonText = entering
    ? 'Comprobando…'
    : error
      ? 'Acceso pendiente de comprobar'
      : !schedule
        ? 'Consultando fechas…'
        : !availability.canAccess
          ? availability.state === 'upcoming'
            ? 'Disponible próximamente'
            : availability.state === 'finished'
              ? 'Curso finalizado'
              : 'Curso no disponible'
          : !hasModules
            ? 'Contenido en preparación'
            : enrollmentBlocked
              ? checkingStarted
                ? 'Consultando inscripción…'
                : 'Inscripción pendiente de comprobar'
              : hasStarted
                ? 'Continuar'
                : 'Comenzar curso';

  return (
    <div className={styles.container}>
      {schedule && (
        <>
          <div className={styles.dates}>
            <div>
              <FiCalendar aria-hidden="true" />

              <div>
                <span>Inicio</span>

                <strong>
                  {formatDate(schedule.start_date)}
                </strong>
              </div>
            </div>

            <div>
              <FiCalendar aria-hidden="true" />

              <div>
                <span>Finalización</span>

                <strong>
                  {formatDate(schedule.end_date)}
                </strong>
              </div>
            </div>
          </div>

          <span
            className={`${styles.badge} ${
              availability.canAccess
                ? styles.available
                : styles.closed
            }`}
          >
            {availability.label}
          </span>
        </>
      )}

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      <button
        type="button"
        className={styles.button}
        disabled={
          entering ||
          Boolean(error) ||
          !availability.canAccess ||
          !hasModules ||
          enrollmentBlocked
        }
        aria-busy={entering}
        aria-haspopup={
          !hasStarted && availability.canAccess
            ? 'dialog'
            : undefined
        }
        onClick={handleEnter}
      >
        {buttonText}
      </button>
    </div>
  );
};

export default CourseAvailability;