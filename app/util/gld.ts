/**
 * Reading a GLD observation series, which BRO gives in WaterML 2.0: its type and
 * process are named parameters, its status a URN, and each point carries its
 * quality control status as a qualifier.
 */
import type { Coded, GLD } from "@bedrock-engineer/bro-xml-parser";
import type { GLDObservation } from "~/types/bro-data";

/** The value of the named parameter `name` among `parameters`, if there is one. */
function namedValue(
  parameters: ReadonlyArray<GLD.NamedValue>,
  name: string,
): Coded | null {
  return parameters.find((parameter) => parameter.name === name)?.value ?? null;
}

/** The type of an observation series: `reguliereMeting`, `controlemeting`. */
export function getObservationType(observation: GLDObservation): Coded | null {
  return namedValue(
    observation.metadata?.parameter ?? [],
    "urn:bro:gld:ObservationMetadata:observationType",
  );
}

/**
 * A parameter of the process an observation series was made with:
 * `evaluationProcedure`, `airPressureCompensationType`, `measurementInstrumentType`.
 */
export function getProcessParameter(
  observation: GLDObservation,
  parameter: string,
): Coded | null {
  return namedValue(
    observation.procedure?.parameter ?? [],
    `urn:bro:gld:ObservationProcess:${parameter}`,
  );
}

/**
 * The status of an observation series (`voorlopig`, `volledigBeoordeeld`): BRO
 * gives it as a URN in its code list, `urn:bro:gld:StatusCode:voorlopig`.
 */
export function getObservationStatus(
  observation: GLDObservation,
): Coded | null {
  const urn = observation.metadata?.status;
  if (!urn) {
    return null;
  }
  const separator = urn.lastIndexOf(":");
  return { code: urn.slice(separator + 1), codeSpace: urn.slice(0, separator) };
}

type GLDPoint = GLDObservation["result"]["point"][number];

/** A point's groundwater level in metres (NAP), or null when it has none in metres. */
export function getLevel(point: GLDPoint): number | null {
  return point.value?.uom === "m" ? point.value.value : null;
}

/** A point's quality control status (`goedgekeurd`, `afgekeurd`, `nogNietBeoordeeld`). */
export function getQualityControl(point: GLDPoint): string | null {
  return (
    point.metadata?.qualifier.find(
      (qualifier) => qualifier.codeSpace === "urn:bro:gld:StatusQualityControl",
    )?.value ?? null
  );
}
