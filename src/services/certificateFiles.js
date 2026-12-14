const BASE_URL = (
  import.meta.env.VITE_API_URL ||
  'http://localhost:5000/api'
).replace(/\/+$/, '');

async function requestFile(
  endpoint,
  options = {}
) {
  const controller =
    new AbortController();

  const timer = window.setTimeout(
    () => controller.abort(),
    60000
  );

  const token =
    localStorage.getItem('token');

  try {
    const response = await fetch(
      `${BASE_URL}${endpoint}`,
      {
        ...options,
        signal: controller.signal,

        headers: {
          ...(options.headers || {}),

          ...(token
            ? {
                Authorization:
                  `Bearer ${token}`,
              }
            : {}),
        },
      }
    );

    if (!response.ok) {
      const data =
        await response
          .json()
          .catch(() => ({}));

      throw new Error(
        data.message ||
          `No se pudo procesar el archivo (${response.status}).`
      );
    }

    if (
      options.method === 'POST'
    ) {
      return await response.json();
    }

    if (
      !response.headers
        .get('content-type')
        ?.includes(
          'application/pdf'
        )
    ) {
      throw new Error(
        'El servidor no devolvió un PDF.'
      );
    }

    const blob =
      await response.blob();

    if (!blob.size) {
      throw new Error(
        'El PDF está vacío.'
      );
    }

    return blob;
  } catch (error) {
    if (
      error.name === 'AbortError'
    ) {
      throw new Error(
        'La operación tardó demasiado. Vuelve a actualizar antes de reintentar.'
      );
    }

    throw error;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function downloadCertificateFile(
  endpoint,
  filename
) {
  const blob = await requestFile(
    endpoint
  );

  const url =
    URL.createObjectURL(blob);

  const link =
    document.createElement('a');

  link.href = url;
  link.download = filename;

  document.body.appendChild(link);
  link.click();
  link.remove();

  window.setTimeout(
    () => URL.revokeObjectURL(url),
    60000
  );
}

export async function uploadSignedCertificateFile(
  id,
  code,
  file
) {
  if (
    !file ||
    file.size > 8 * 1024 * 1024 ||
    file.size < 100
  ) {
    throw new Error(
      'Selecciona un PDF de hasta 8 MB.'
    );
  }

  if (
    !file.name
      .toLowerCase()
      .endsWith('.pdf')
  ) {
    throw new Error(
      'El archivo debe tener extensión .pdf.'
    );
  }

  const header = await file
    .slice(0, 5)
    .text();

  if (header !== '%PDF-') {
    throw new Error(
      'El archivo seleccionado no es un PDF reconocible.'
    );
  }

  return requestFile(
    `/certificates/admin/${id}/signed?checked=true&code=${encodeURIComponent(code)}`,
    {
      method: 'POST',

      headers: {
        'Content-Type':
          'application/pdf',
      },

      body: file,
    }
  );
}