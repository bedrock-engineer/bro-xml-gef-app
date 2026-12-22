import { BHRGT_UNITS, type BHRGT } from "@bedrock-engineer/bro-xml-parser";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { formatIndication, withUnit } from "~/util/format";
import type { TranslateFunction } from "~/util/plot-config";
import { CodeValue } from "~/components/code-value";
import { PlotDownloadButtons } from "~/components/plot-download-buttons";
import { PlotFigure } from "~/components/plot-figure";
import {
  buildCompressionPath,
  buildPorePressureHistoryPlot,
  buildPorePressureRatioPlot,
  buildSettlementCharacteristicsPlot,
  buildSettlementHeightChangePlot,
  buildSettlementTimeSeriesPlot,
  buildStressHistoryPlot,
  compressionStepTypes,
  isRateControlled,
  stepsInOrder,
  stepTypeStyle,
} from "./settlement-characteristics-plot";
import {
  booleanRow,
  codedRow,
  ConditionRows,
  quantityRow,
  TestConditions,
} from "./test-conditions";

const UNITS =
  BHRGT_UNITS.boreholeSampleAnalysis.investigatedInterval
    .settlementCharacteristicsDetermination;
const SATURATION_UNITS = UNITS.saturationStageAtCompression;
const STEP_UNITS = UNITS.determinationStep;
const RECORD_UNITS = STEP_UNITS.stressChangeDuringSettlement;

interface SettlementCharacteristicsDisplayProps {
  data: BHRGT.SettlementCharacteristicsDetermination;
  baseFilename: string;
}
export function SettlementCharacteristicsDisplay({
  data,
  baseFilename,
}: SettlementCharacteristicsDisplayProps) {
  const { t } = useTranslation();
  const plotRef = useRef<HTMLDivElement>(null);
  const saturation = data.saturationStageAtCompression;
  const compressionTypes = compressionStepTypes(buildCompressionPath(data));
  // A rate-controlled (CRS) test strains at a constant rate, so its strain
  // against log time says nothing; it gets the pore pressure ratio and the
  // stress and pore pressure history instead.
  const rateControlled = isRateControlled(data);
  const hasStressRecords = data.determinationStep.some(
    (step) => step.stressChangeDuringSettlement.length > 0,
  );
  const hasStrainSeries = !rateControlled && hasStressRecords;
  const hasRateHistory = rateControlled && hasStressRecords;
  const hasPorePressure = data.determinationStep.some((step) =>
    step.stressChangeDuringSettlement.some(
      (record) => record.excessPoreWaterPressure !== null,
    ),
  );
  const hasHeightSeries = data.determinationStep.some(
    (step) => step.heightChangeDuringSettlement.length > 0,
  );

  return (
    <div className="border border-gray-5 rounded-sm p-4">
      <h4 className="font-medium mbe-3">{t("settlementCharacteristics")}</h4>

      <div className="mbe-3 text-sm">
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
          <ConditionRows
            rows={[
              codedRow(t("method"), data.determinationMethod),
              quantityRow(
                t("ringDiameter"),
                data.ringDiameter,
                UNITS.ringDiameter,
              ),
              quantityRow(
                t("temperature"),
                data.temperature,
                UNITS.temperature,
              ),
              quantityRow(
                t("maximumStressDifference"),
                saturation?.maximumStressDifference,
                SATURATION_UNITS.maximumStressDifference,
              ),
              quantityRow(
                t("maximumStrain"),
                saturation?.maximumStrain,
                SATURATION_UNITS.maximumStrain,
                2,
              ),
            ]}
          />
        </dl>
      </div>

      <StepsTable data={data} />

      {compressionTypes.length > 0 && (
        <>
          <PlotFigure
            containerRef={plotRef}
            render={() =>
              buildSettlementCharacteristicsPlot(data, t as TranslateFunction)
            }
            deps={[data, t]}
          />

          {/* Legend: the step types the curve passes through */}
          <div className="mbs-3 flex gap-4 justify-center text-sm">
            {compressionTypes.map((stepType) => {
              const style = stepTypeStyle(stepType);
              return (
                <div key={stepType} className="flex items-center gap-2">
                  <svg aria-hidden="true" width="16" height="2">
                    <line
                      x1="0"
                      y1="1"
                      x2="16"
                      y2="1"
                      stroke={style.color}
                      strokeWidth="2"
                      strokeDasharray={style.dash ?? undefined}
                    />
                  </svg>
                  <span>
                    {style.labelKey === null ? stepType : t(style.labelKey)}
                  </span>
                </div>
              );
            })}
          </div>

          <PlotDownloadButtons containerRef={plotRef} filename={baseFilename} />
        </>
      )}

      {/* CRS: pore pressure ratio and test history (step-type legend above) */}
      {hasRateHistory && hasPorePressure && (
        <div className="mbs-4">
          <h5 className="text-sm font-medium mbe-2 text-center">
            {t("porePressureRatio")}
          </h5>
          <PlotFigure
            render={() =>
              buildPorePressureRatioPlot(data, t as TranslateFunction)
            }
            deps={[data, t]}
            filename={`${baseFilename}-pore-pressure-ratio`}
          />
        </div>
      )}
      {hasRateHistory && (
        <div className="mbs-4">
          <h5 className="text-sm font-medium mbe-2 text-center">
            {t("testHistory")}
          </h5>
          <PlotFigure
            render={() => buildStressHistoryPlot(data, t as TranslateFunction)}
            deps={[data, t]}
            filename={`${baseFilename}-stress-history`}
          />
          {hasPorePressure && (
            <PlotFigure
              render={() =>
                buildPorePressureHistoryPlot(data, t as TranslateFunction)
              }
              deps={[data, t]}
              filename={`${baseFilename}-pore-pressure-history`}
            />
          )}
        </div>
      )}

      {/* Per-step consolidation curves (strain or height vs log time) */}
      {hasStrainSeries && (
        <div className="mbs-4">
          <h5 className="text-sm font-medium mbe-2 text-center">
            {t("settlementTimeCurves")}
          </h5>
          <PlotFigure
            render={() =>
              buildSettlementTimeSeriesPlot(data, t as TranslateFunction)
            }
            deps={[data, t]}
            filename={`${baseFilename}-time-series`}
          />
        </div>
      )}
      {hasHeightSeries && (
        <div className="mbs-4">
          <h5 className="text-sm font-medium mbe-2 text-center">
            {t("settlementHeightCurves")}
          </h5>
          <PlotFigure
            render={() =>
              buildSettlementHeightChangePlot(data, t as TranslateFunction)
            }
            deps={[data, t]}
            filename={`${baseFilename}-height`}
          />
        </div>
      )}

      <TestConditions
        rows={[
          booleanRow(t("filterPaperUsed"), data.filterPaperUsed, t),
          booleanRow(
            t("apparatusDeformationApplied"),
            data.apparatusDeformationApplied,
            t,
          ),
          booleanRow(
            t("bearingFrictionCorrectionApplied"),
            data.bearingFrictionCorrectionApplied,
            t,
          ),
          booleanRow(t("irregularResult"), data.irregularResult, t),
          booleanRow(t("porousDiscWet"), saturation?.porousDiscWet, t),
          quantityRow(
            t("backPressure"),
            saturation?.backPressure,
            SATURATION_UNITS.backPressure,
          ),
          booleanRow(t("constantHeight"), saturation?.constantHeight, t),
          quantityRow(
            t("specimenHeightAfterwards"),
            saturation?.specimenHeightAfterwards,
            SATURATION_UNITS.specimenHeightAfterwards,
          ),
          booleanRow(
            t("disturbanceInduced"),
            saturation?.disturbanceInduced,
            t,
          ),
        ]}
      />
    </div>
  );
}

interface StepsTableProps {
  data: BHRGT.SettlementCharacteristicsDetermination;
}

/** "first → last" of a step's stress records, "–" without records. */
function recordRange(
  records: Array<BHRGT.StressAtSpecificSettlement>,
  value: (record: BHRGT.StressAtSpecificSettlement) => number,
): string {
  const first = records[0];
  const last = records.at(-1);
  return first === undefined || last === undefined
    ? "–"
    : `${value(first)} → ${value(last)}`;
}

/**
 * Summary table of the steps: type, stress and strain, rate and flags. A
 * load-controlled step has its stress and 24 h strain; a rate-controlled step
 * has neither, so it shows how stress and strain ran over its records.
 */
function StepsTable({ data }: StepsTableProps) {
  const { t } = useTranslation();
  const steps = stepsInOrder(data);

  if (steps.length === 0) {
    return null;
  }

  const rateControlled = isRateControlled(data);
  const hasRate = steps.some((step) => step.deformationRate != null);
  const hasSwell = steps.some((step) => step.swellObserved != null);
  const hasWet = steps.some((step) => step.wetPerformed != null);

  // BRO fixes the unit per column, so it is stated once in the header and the
  // cells hold bare numbers.
  const stressHeader = rateControlled
    ? withUnit("σ′v", RECORD_UNITS.verticalEffectiveStress)
    : withUnit("σ′v", STEP_UNITS.verticalStress);
  const strainHeader = rateControlled
    ? withUnit("ε", RECORD_UNITS.verticalStrain)
    : withUnit("ε (24h)", STEP_UNITS.strainPoint24hours);

  return (
    <div className="overflow-x-auto mbe-4">
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr className="border-be border-gray-6">
            <th
              scope="col"
              className="py-2 px-2 text-start text-gray-11 font-medium"
            >
              {t("step")}
            </th>
            <th
              scope="col"
              className="py-2 px-2 text-start text-gray-11 font-medium"
            >
              {t("stepType")}
            </th>
            <th
              scope="col"
              className="py-2 px-2 text-end text-gray-11 font-medium"
            >
              {stressHeader}
            </th>
            <th
              scope="col"
              className="py-2 px-2 text-end text-gray-11 font-medium"
            >
              {strainHeader}
            </th>
            {hasRate && (
              <th
                scope="col"
                className="py-2 px-2 text-end text-gray-11 font-medium"
              >
                {withUnit(t("deformationRate"), STEP_UNITS.deformationRate)}
              </th>
            )}
            {hasSwell && (
              <th
                scope="col"
                className="py-2 px-2 text-end text-gray-11 font-medium"
              >
                {t("swellObserved")}
              </th>
            )}
            {hasWet && (
              <th
                scope="col"
                className="py-2 px-2 text-end text-gray-11 font-medium"
              >
                {t("wetPerformed")}
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {steps.map((step) => (
            <tr key={step.stepNumber} className="border-be border-gray-4">
              <td className="py-2 px-2">{step.stepNumber}</td>
              <td className="py-2 px-2">
                <CodeValue coded={step.stepType} />
              </td>
              <td className="py-2 px-2 text-end font-mono">
                {rateControlled
                  ? recordRange(
                      step.stressChangeDuringSettlement,
                      (record) => record.verticalEffectiveStress,
                    )
                  : (step.verticalStress ?? "–")}
              </td>
              <td className="py-2 px-2 text-end font-mono">
                {rateControlled
                  ? recordRange(
                      step.stressChangeDuringSettlement,
                      (record) => record.verticalStrain,
                    )
                  : (step.strainPoint24hours?.toFixed(2) ?? "–")}
              </td>
              {hasRate && (
                <td className="py-2 px-2 text-end font-mono">
                  {step.deformationRate ?? "–"}
                </td>
              )}
              {hasSwell && (
                <td className="py-2 px-2 text-end">
                  {formatIndication(step.swellObserved, t) ?? "–"}
                </td>
              )}
              {hasWet && (
                <td className="py-2 px-2 text-end">
                  {formatIndication(step.wetPerformed, t) ?? "–"}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
