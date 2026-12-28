import { analytics } from "~/util/analytics";
import type { TFunction } from "i18next";
import { TrashIcon } from "lucide-react";
import {
  lazy,
  Suspense,
  useEffect,
  useEffectEvent,
  useMemo,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import { Button } from "react-aria-components";
import { useTranslation } from "react-i18next";
import {
  useLocation,
  useNavigate,
  useNavigation,
  useRevalidator,
} from "react-router";
import { type SessionFile, sessionFilesStore } from "~/state/session-files";
import {
  getBroId,
  getFileType,
  getFormat,
  type LoadedData,
  parseBRO,
} from "~/types/bro-data";
import { isGefFilename, parseGEF } from "~/types/gef";
import {
  type RouteObjectResult,
  registerFlight,
  rememberLoadSource,
  resolveFlight,
} from "~/types/bro-route";
import { broIdPattern } from "~/util/bro-id";
import { downloadFile } from "~/util/download";
import { useLocale, useSite } from "~/site/use-site";
import { recordLoadedFiles } from "~/util/person-file-stats";
import { Card } from "./card";
import { FileTable } from "./file-table";
import { MapSection } from "./map-section";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";
import { UploadCard } from "./upload-card";

// The detail views pull in Observable Plot, d3 and every data type's plots
// (~1.3 MB). None of it is needed until a file is open, so it is its own
// chunk, preloaded once the browser is idle after the first render.
const loadSelectedObjectPanel = () => import("./selected-object-panel");
const SelectedObjectPanel = lazy(() =>
  loadSelectedObjectPanel().then((module) => ({
    default: module.SelectedObjectPanel,
  })),
);

function translateError(error: string, t: TFunction): string {
  // Classified /:broId loader failures (the BRO's own rejection reasons are
  // passed through as-is and don't take this branch)
  if (error.startsWith("bro:")) {
    switch (error.slice("bro:".length)) {
      case "rate-limited": {
        return t("broErrorRateLimited");
      }
      case "unavailable": {
        return t("broErrorUnavailable");
      }
      case "unsupported": {
        return t("broErrorUnsupported");
      }
      default: {
        return t("broErrorGeneric");
      }
    }
  }
  // Handle BROParseError codes
  if (error === "UNKNOWN_BRO_TYPE" || error === "unknownBROFileType") {
    return t("unknownBROFileType");
  }
  if (error === "INVALID_XML" || error === "invalidXML") {
    return t("invalidXML");
  }
  if (error === "MISSING_NAMESPACE") {
    return t("unknownBROFileType");
  }
  if (error === "UNSUPPORTED_SCHEMA") {
    return t("unknownBROFileType");
  }
  return error;
}

/**
 * Stable, low-cardinality label for a parse failure, for analytics: the
 * BROParseError code (UNSUPPORTED_SCHEMA, INVALID_XML, ...), the app's own
 * "unknownBROFileType" rejection, or the error's class name as a fallback.
 */
function parseErrorCode(reason: unknown): string {
  if (
    typeof reason === "object" &&
    reason !== null &&
    "code" in reason &&
    typeof reason.code === "string"
  ) {
    return reason.code;
  }
  if (reason instanceof Error) {
    return reason.message === "unknownBROFileType"
      ? reason.message
      : reason.name;
  }
  return "unknown";
}

/** Where a loaded file came from, judged by its name in the file table. */
function downloadSource(filename: string): "registry" | "sample" | "upload" {
  if (broIdPattern.test(filename)) {
    return "registry";
  }
  return filename.startsWith("example_") ? "sample" : "upload";
}

/** Lower-cased extension of a filename, or "none" when it has no extension. */
function fileExtension(filename: string): string {
  const match = /\.([^.]+)$/.exec(filename);
  return match?.[1]?.toLowerCase() ?? "none";
}

/** File Handling API (Chromium): files the OS opened with the installed app */
interface LaunchQueue {
  setConsumer(
    consumer: (params: {
      files: ReadonlyArray<{ getFile(): Promise<File> }>;
    }) => Promise<void>,
  ): void;
}

/**
 * Parse a file: GEF by extension, BRO XML otherwise. GEF gets the bytes, as
 * not every GEF file is UTF-8.
 */
function parseBytes(bytes: ArrayBuffer, filename: string): Promise<LoadedData> {
  return isGefFilename(filename)
    ? parseGEF(bytes)
    : parseBRO(new TextDecoder().decode(bytes));
}

async function parseFile(file: File): Promise<LoadedData> {
  return parseBytes(await file.arrayBuffer(), file.name);
}

interface AppProps {
  /** Result of the /:broId route loader, or null on the bare root URL. */
  routeObject: RouteObjectResult | null;
}

export function App({ routeObject }: AppProps) {
  const site = useSite();
  const { t } = useTranslation();
  const [isPending, startTransition] = useTransition();
  // Selection among uploads; registry-object selection is the URL itself.
  const [uploadSelection, setUploadSelection] = useState("");
  const [failedFiles, setFailedFiles] = useState<
    Array<{ name: string; error: string }>
  >([]);

  const navigate = useNavigate();
  const location = useLocation();
  const navigation = useNavigation();

  // Every file loaded this session (uploads, samples, route-loaded objects)
  const sessionFiles = useSyncExternalStore(
    sessionFilesStore.subscribe,
    sessionFilesStore.getSnapshot,
    sessionFilesStore.getServerSnapshot,
  );

  // The current route object is included explicitly: on a cold hit it
  // reaches the store only after mount (the mirror effect below), and on
  // SSR the store is empty.
  const broData = useMemo(() => {
    const merged: Record<string, LoadedData> = {};
    for (const [name, file] of Object.entries(sessionFiles)) {
      merged[name] = file.data;
    }
    if (routeObject && "data" in routeObject) {
      merged[routeObject.broId] = routeObject.data;
    }
    return merged;
  }, [sessionFiles, routeObject]);

  // Persist a server-rendered (cold hit) route object into the session store
  // so it stays in the file table after navigating away. Pure external-store
  // sync: no state updates, and the store ignores same-value writes.
  useEffect(() => {
    if (routeObject && "data" in routeObject) {
      sessionFilesStore.set(routeObject.broId, { data: routeObject.data });
    }
  }, [routeObject]);

  // Person-level usage summary (max files at once, file types ever seen).
  // Keyed on the loaded set so uploads, samples, and route loads all count.
  useEffect(() => {
    recordLoadedFiles(Object.values(broData));
  }, [broData]);

  // Warm the detail-view chunk while the user is still choosing a file
  useEffect(() => {
    if ("requestIdleCallback" in globalThis) {
      const id = requestIdleCallback(() => void loadSelectedObjectPanel(), {
        timeout: 5000,
      });
      return () => {
        cancelIdleCallback(id);
      };
    }
    const id = setTimeout(() => void loadSelectedObjectPanel(), 2000);
    return () => {
      clearTimeout(id);
    };
  }, []);

  // Files opened with the installed app (the manifest's file_handlers)
  const onLaunchFiles = useEffectEvent((files: Array<File>) => {
    handleFiles(files, "launch").catch((error: unknown) => {
      console.error(error);
    });
  });
  useEffect(() => {
    const { launchQueue } = globalThis as { launchQueue?: LaunchQueue };
    launchQueue?.setConsumer(async ({ files }) => {
      const opened = await Promise.all(files.map((handle) => handle.getFile()));
      if (opened.length > 0) {
        onLaunchFiles(opened);
      }
    });
  }, []);

  // Selection is derived: the URL names the selected registry object; with
  // no object in the URL the upload selection applies. A failed route load
  // selects nothing and renders an inline error card instead.
  const routeError = routeObject && "error" in routeObject ? routeObject : null;
  let selectedFileName = uploadSelection;
  if (routeObject) {
    selectedFileName = "data" in routeObject ? routeObject.broId : "";
  }

  // The BRO ID currently being fetched by a route navigation, if any.
  const pendingSegment =
    navigation.state === "loading" ? navigation.location.pathname.slice(1) : "";
  const pendingBroId = broIdPattern.test(pendingSegment)
    ? pendingSegment
    : null;

  /** Select a loaded file; registry objects live at /:broId, uploads at /. */
  function selectFile(filename: string) {
    if (broIdPattern.test(filename)) {
      if (location.pathname !== `/${filename}`) {
        void navigate(`/${filename}`, { preventScrollReset: true });
      }
      return;
    }
    setUploadSelection(filename);
    if (location.pathname !== "/") {
      void navigate("/", { preventScrollReset: true });
    }
  }

  /**
   * Load and select a BRO object by its ID, returning its data when it is
   * already loaded. Everything else navigates to /:broId and lets the route
   * loader fetch and parse it worker-side.
   */
  function handlePickLocation(
    broId: string,
    source: "map" | "search",
  ): LoadedData | null {
    const existing = Object.entries(broData).find(
      ([, data]) => getBroId(data) === broId,
    );
    if (existing) {
      selectFile(existing[0]);
      return existing[1];
    }
    rememberLoadSource(broId, source);
    void navigate(`/${broId}`, { preventScrollReset: true });
    return null;
  }

  /**
   * Search flow for the map's search box: load the object by BRO ID and
   * return its WGS84 coordinates so the caller can fly the camera there.
   * For fresh loads the coordinates resolve in the route's clientLoader,
   * once the object's data arrives.
   */
  function handleSearchBroId(
    broId: string,
  ): Promise<{ lat: number; lon: number } | null> {
    // Registered before the navigation so the clientLoader finds the flight
    const flight = registerFlight(broId);
    const existing = handlePickLocation(broId, "search");
    if (existing) {
      // Already loaded: no clientLoader will run, so resolve directly.
      resolveFlight(broId, existing);
    }
    return flight;
  }

  async function loadSampleFiles() {
    const { sampleFiles } = site;

    const parsedFiles = sampleFiles.map(async (filename) => {
      const response = await fetch(`/${filename}`);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const bytes = await response.arrayBuffer();
      return {
        filename,
        data: await parseBytes(bytes, filename),
        original: new Blob([bytes], {
          type: isGefFilename(filename) ? "text/plain" : "application/xml",
        }),
      };
    });
    const results = await Promise.allSettled(parsedFiles);

    const successful = results
      .filter(
        (
          r,
        ): r is PromiseFulfilledResult<{
          filename: string;
          data: LoadedData;
          original: Blob;
        }> => r.status === "fulfilled",
      )
      .map((r) => r.value);

    const failed = results
      .map((result, index) => ({ result, filename: sampleFiles[index] }))
      .filter(
        (item): item is { result: PromiseRejectedResult; filename: string } =>
          item.result.status === "rejected",
      )
      .map(({ result, filename }) => ({
        name: filename,
        error:
          result.reason instanceof Error
            ? result.reason.message
            : String(result.reason),
        errorCode: parseErrorCode(result.reason),
      }));

    const entries = Object.fromEntries(
      successful.map(({ filename, data, original }) => [
        filename,
        { data, original },
      ]),
    ) as Record<string, SessionFile>;

    for (const { name, errorCode } of failed) {
      analytics.capture("file_upload_failed", {
        source: "sample",
        error_code: errorCode,
        file_extension: fileExtension(name),
      });
    }

    analytics.capture("files_processed", {
      source: "sample",
      file_count: sampleFiles.length,
      successful_file_count: successful.length,
      failed_file_count: failed.length,
      file_types: [...new Set(successful.map(({ data }) => getFileType(data)))],
    });

    startTransition(() => {
      sessionFilesStore.setMany(entries);
      setFailedFiles((previous) => [...previous, ...failed]);
      if (successful[0]) {
        selectFile(successful[0].filename);
      }
    });
  }

  async function handleFiles(
    fileList: FileList | Array<File> | null,
    method: "drop" | "picker" | "launch",
  ) {
    const files = [...(fileList ?? [])];

    if (files.length > 0) {
      const results = await Promise.allSettled(
        files.map((file) => parseFile(file)),
      );

      const parsed = results
        .map((result, index) => ({ result, file: files[index] }))
        .filter(
          (
            item,
          ): item is {
            result: PromiseFulfilledResult<LoadedData>;
            file: File;
          } => item.result.status === "fulfilled",
        );

      const failed = results
        .map((result, index) => ({ result, file: files[index] }))
        .filter(
          (item): item is { result: PromiseRejectedResult; file: File } =>
            item.result.status === "rejected",
        )
        .map(({ result, file }) => ({
          name: file.name,
          error:
            result.reason instanceof Error
              ? result.reason.message
              : String(result.reason),
          errorCode: parseErrorCode(result.reason),
          sizeBytes: file.size,
        }));

      // A File is already a Blob, so the upload itself is the download source
      const entries = Object.fromEntries(
        parsed.map(({ result, file }) => [
          file.name,
          { data: result.value, original: file },
        ]),
      ) as Record<string, SessionFile>;

      // One event per failure (unlike files_processed, which is per batch)
      // so the error code and file shape can be broken down directly.
      for (const { name, errorCode, sizeBytes } of failed) {
        analytics.capture("file_upload_failed", {
          source: "upload",
          error_code: errorCode,
          file_extension: fileExtension(name),
          file_size_bytes: sizeBytes,
        });
      }

      analytics.capture("files_processed", {
        source: "upload",
        upload_method: method,
        file_count: files.length,
        successful_file_count: parsed.length,
        failed_file_count: failed.length,
        file_types: [
          ...new Set(parsed.map(({ result }) => getFileType(result.value))),
        ],
      });

      startTransition(() => {
        sessionFilesStore.setMany(entries);
        setFailedFiles((previous) => [...previous, ...failed]);

        if (files[0]) {
          selectFile(files[0].name);
        }
      });
    }
  }

  const selectedFile = selectedFileName ? broData[selectedFileName] : undefined;

  return (
    <div className="pancake">
      <SiteHeader isHome />

      <main className="main-grid px-2 pbs-6 pbe-12">
        <div className="mbe-2">
          <UploadCard
            isPending={isPending}
            onFiles={(files) => {
              handleFiles(files, "picker").catch((error: unknown) => {
                console.error(error);
              });
            }}
            onLoadSamples={() => {
              loadSampleFiles().catch((error: unknown) => {
                console.error(error);
              });
            }}
          />

          {failedFiles.length > 0 && (
            <div className="mbe-4 p-4 bg-red-50 border border-red-200 rounded-sm">
              <h2 className="text-red-800 font-semibold mbe-2">
                {t("failedToParse", { count: failedFiles.length })}
              </h2>
              <ul className="space-y-1">
                {failedFiles.map(({ name, error }) => (
                  <li key={name} className="text-sm text-red-700">
                    <span className="font-medium">{name}</span>:{" "}
                    {translateError(error, t)}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <FileTable
            broData={broData}
            selectedFileName={selectedFileName}
            onSelectionChange={selectFile}
            onFileDrop={(files) => {
              handleFiles(files, "drop").catch((error: unknown) => {
                console.error(error);
              });
            }}
            onFileDownload={(filename) => {
              const downloaded = broData[filename];
              const format = downloaded ? getFormat(downloaded) : undefined;
              // Event name predates GEF support; kept for continuity, with
              // the format to tell BRO XML and GEF downloads apart.
              analytics.capture("xml_downloaded", {
                file_type: downloaded ? getFileType(downloaded) : undefined,
                format,
                source: downloadSource(filename),
              });

              const original = sessionFiles[filename]?.original;
              if (original) {
                // Uploads keep their own name (.xml or .gef); registry
                // objects cached this session are named by BRO ID.
                downloadFile(
                  original,
                  /\.(xml|gef)$/i.test(filename) ? filename : `${filename}.xml`,
                  format === "GEF" ? "text/plain" : "application/xml",
                );
                return;
              }
              // Route-loaded objects arrive parsed; their XML is served by
              // the (edge-cached) download endpoint instead.
              if (broIdPattern.test(filename)) {
                const anchor = document.createElement("a");
                anchor.href = `/api/bro/${filename}`;
                anchor.download = `${filename}.xml`;
                document.body.append(anchor);
                anchor.click();
                anchor.remove();
              }
            }}
            onFileRemove={(filename) => {
              const removedFile = broData[filename];
              analytics.capture("file_removed", {
                file_type: removedFile ? getFileType(removedFile) : undefined,
                remaining_file_count: Math.max(
                  Object.keys(broData).length - 1,
                  0,
                ),
              });

              sessionFilesStore.delete(filename);

              if (selectedFileName === filename) {
                const remaining = Object.keys(broData).find(
                  (f) => f !== filename,
                );
                selectFile(remaining ?? "");
              }
            }}
          />

          {Object.keys(broData).length > 0 && (
            <Button
              className="button mbs-2 ms-auto"
              onPress={() => {
                const loadedFiles = Object.values(broData);
                analytics.capture("files_cleared", {
                  file_count: loadedFiles.length,
                  file_types: [
                    ...new Set(loadedFiles.map((file) => getFileType(file))),
                  ],
                  failed_file_count: failedFiles.length,
                });
                sessionFilesStore.clear();
                selectFile("");
                setFailedFiles([]);
              }}
            >
              {t("clearAllFiles")} <TrashIcon size={14} />
            </Button>
          )}

          <MapSection
            broData={broData}
            selectedFileName={selectedFileName}
            pendingBroId={pendingBroId}
            onSelectFile={selectFile}
            onPickLocation={(broId) => {
              handlePickLocation(broId, "map");
            }}
            onSearchBroId={handleSearchBroId}
          />
        </div>

        <DetailColumn
          selectedFile={selectedFile}
          selectedFileName={selectedFileName}
          files={broData}
          routeError={routeError}
        />
      </main>

      <SiteFooter />
    </div>
  );
}

/** The right-hand column: the selected file, a load error, or the intro. */
function DetailColumn({
  selectedFile,
  selectedFileName,
  files,
  routeError,
}: {
  selectedFile: LoadedData | undefined;
  selectedFileName: string;
  files: Record<string, LoadedData>;
  routeError: Extract<RouteObjectResult, { error: unknown }> | null;
}) {
  if (selectedFile) {
    return (
      <Suspense fallback={null}>
        <SelectedObjectPanel
          file={selectedFile}
          filename={selectedFileName}
          files={files}
        />
      </Suspense>
    );
  }
  if (routeError) {
    return <RouteLoadError result={routeError} />;
  }
  return <MarketingMessage />;
}

/**
 * Shown in the detail area when the URL names a BRO object that failed to
 * load during a client navigation. The URL deliberately stays on the failed
 * ID (a shared link to it shows the equivalent full-page error), and retry
 * revalidates the route, which re-runs the loaders.
 */
function RouteLoadError({
  result,
}: {
  result: Extract<RouteObjectResult, { error: unknown }>;
}) {
  const { t } = useTranslation();
  const revalidator = useRevalidator();
  const { broId, error } = result;
  const retryable =
    error.kind === "rate-limited" ||
    error.kind === "unavailable" ||
    error.kind === "error";
  const detail =
    error.reason ??
    (error.kind === "rejected"
      ? t("broErrorRejected", { broId })
      : translateError(`bro:${error.kind}`, t));

  return (
    <div className="self-start p-4 bg-red-50 border border-red-200 rounded-sm space-y-3">
      <h2 className="text-red-800 font-semibold">
        {t("broErrorLoadFailed", { broId })}
      </h2>
      <p className="text-sm text-red-700">{detail}</p>
      {retryable && (
        <Button
          className="button"
          isDisabled={revalidator.state === "loading"}
          onPress={() => {
            void revalidator.revalidate();
          }}
        >
          {t("broErrorRetry")}
        </Button>
      )}
    </div>
  );
}

function MarketingMessage() {
  const { t } = useTranslation();
  // The Dutch BRO/XML page speaks to this viewer's audience directly; there
  // is no English version, so English visitors get the general services page
  const servicesUrl =
    useLocale() === "nl"
      ? "https://bedrock.engineer/nl/bro-xml/"
      : "https://bedrock.engineer/services/";

  return (
    <Card>
      <p className="text-gray-11 mbe-4">{t("uploadBroFile")}</p>

      <div className="border-bs border-gray-6 pbs-4 text-sm text-gray-11">
        <a
          href="https://bedrock.engineer"
          className="mbe-3 inline-flex items-center gap-2 font-condensed text-xl leading-none text-gray-12 transition-colors hover:text-green-11 active:text-green-12"
        >
          <img
            src="/bedrock.svg"
            width={29}
            height={32}
            alt=""
            className="h-[1.6em] w-auto flex-none"
          />
          Bedrock.engineer
        </a>

        <p className="mbe-2 font-medium text-gray-12">
          {t("emptyStateTagline")}
        </p>
        <ul className="mbe-3 list-disc list-inside space-y-1">
          <li>{t("emptyStateBullet1")}</li>
          <li>{t("emptyStateBullet2")}</li>
          <li>{t("emptyStateBullet3")}</li>
          <li>{t("emptyStateBullet4")}</li>
        </ul>

        <p className="flex flex-wrap gap-x-4 gap-y-1">
          <a href={servicesUrl} className="link font-medium">
            {t("emptyStateServices")}
          </a>
          <a
            href="https://bedrock.engineer/demos/"
            className="link font-medium"
          >
            {t("emptyStateDemos")}
          </a>
          <a href="mailto:info@bedrock.engineer" className="link font-medium">
            {t("emptyStateContact")}
          </a>
        </p>
      </div>
    </Card>
  );
}
