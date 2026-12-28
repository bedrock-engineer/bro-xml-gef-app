import type { BoreSpecimen, Coded } from "@bedrock-engineer/gef-parser";
import { useTranslation } from "react-i18next";
import { Card, CardTitle } from "~/components/card";

interface SpecimenTableProps {
  specimens: Array<BoreSpecimen>;
  /** GEF stores sample remarks once for the whole file */
  remarks: Array<string>;
}

/** A specimen code in words, else as in the file */
export function formatCoded(coded: Coded | undefined): string | undefined {
  return coded && (coded.text ?? coded.value);
}

const code = (coded: Coded | undefined) => formatCoded(coded) ?? "–";

const formatDepth = (depth: number | undefined) =>
  depth === undefined ? "?" : depth.toFixed(2);

/** "1.20 – 1.50", with "?" for a depth the file doesn't give */
export function formatSpecimenDepths(specimen: BoreSpecimen): string {
  return `${formatDepth(specimen.depthTop)} – ${formatDepth(specimen.depthBottom)}`;
}

const th = "py-2 px-2 text-gray-11 font-medium";
const td = "py-2 px-2";

/** Samples taken from a GEF borehole */
export function SpecimenTable({ specimens, remarks }: SpecimenTableProps) {
  const { t } = useTranslation();

  if (specimens.length === 0) {
    return null;
  }

  return (
    <Card>
      <CardTitle>{t("specimensCount", { count: specimens.length })}</CardTitle>

      {remarks.length > 0 && (
        <ul className="mbe-4 list-disc list-inside text-sm text-gray-12">
          {remarks.map((remark, index) => (
            <li key={index}>{remark}</li>
          ))}
        </ul>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse tabular-nums">
          <thead>
            <tr className="border-be border-gray-6 text-start">
              <th scope="col" className={th}>
                #
              </th>
              <th scope="col" className={th}>
                {t("code")}
              </th>
              <th scope="col" className={th}>
                {t("depthRange")} (m)
              </th>
              <th scope="col" className={`${th} text-end`}>
                {t("diameterSampleMm")}
              </th>
              <th scope="col" className={`${th} text-end`}>
                {t("diameterApparatusMm")}
              </th>
              <th scope="col" className={th}>
                {t("dateTime")}
              </th>
              <th scope="col" className={th}>
                {t("sampleCondition")}
              </th>
              <th scope="col" className={th}>
                {t("apparatusType")}
              </th>
              <th scope="col" className={th}>
                {t("wallMethod")}
              </th>
            </tr>
          </thead>
          <tbody>
            {specimens.map((specimen) => (
              <tr
                key={specimen.number}
                className="border-be border-gray-4 last:border-0"
              >
                <td className={td}>{specimen.number}</td>
                <td className={td}>{specimen.code ?? "–"}</td>
                <td className={`${td} whitespace-nowrap`}>
                  {formatSpecimenDepths(specimen)}
                </td>
                <td className={`${td} text-end`}>{specimen.diameter ?? "–"}</td>
                <td className={`${td} text-end`}>
                  {specimen.samplerDiameter ?? "–"}
                </td>
                <td className={`${td} whitespace-nowrap`}>
                  {[specimen.date, specimen.time].filter(Boolean).join(" ") ||
                    "–"}
                </td>
                <td className={td}>{code(specimen.disturbance)}</td>
                <td className={td}>{code(specimen.sampler)}</td>
                <td className={td}>
                  {code(specimen.samplerWall)} / {code(specimen.method)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
