import { BHRGT_UNITS, type BHRGT } from "@bedrock-engineer/bro-xml-parser";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { formatCode, formatQuantity } from "~/util/format";
import { CHART_COLORS, type TranslateFunction } from "~/util/plot-config";
import { PlotFigure } from "~/components/plot-figure";
import {
  buildPorePressureStrainPlot,
  buildStressPathPlot,
  buildTriaxialMohrCirclesPlot,
  buildTriaxialStressStrainPlot,
  buildVolumetricChangeStrainPlot,
  computeMohrCircles,
  findPeak,
  followsStressDefinitions,
} from "./triaxial-tests-plots";
import { SeriesHeading, specimenDepth } from "./series-heading";
import type { Specimen } from "./test-series";
import {
  booleanRow,
  ConditionRows,
  quantityRow,
  TestConditions,
} from "./test-conditions";

const UNITS =
  BHRGT_UNITS.boreholeSampleAnalysis.investigatedInterval
    .shearStressChangeDuringLoadingDetermination;
const SPECIMEN_UNITS = UNITS.madeSpecimenForLoading;
const SATURATION_UNITS = UNITS.saturationStageAtLoading;
const CONSOLIDATION_UNITS = UNITS.consolidationStageAtLoading;
const RECORD_UNITS = UNITS.loadStage.shearStressChangeDuringLoading;

interface TriaxialTestsDisplayProps {
  /** The specimens of one test series (see `testSeries`), or a single test */
  specimens: Array<Specimen<BHRGT.ShearStressChangeDuringLoadingDetermination>>;
  baseFilename: string;
}
export function TriaxialTestsDisplay({
  specimens,
  baseFilename,
}: TriaxialTestsDisplayProps) {
  const { t } = useTranslation();
  const tests = useMemo(
    () => specimens.map((specimen) => specimen.test),
    [specimens],
  );

  // Mohr circle data per test (also drives the legend and details below)
  const mohrCircles = useMemo(() => computeMohrCircles(tests), [tests]);

  const testsWithData = tests.filter(
    (test) => test.loadStage.shearStressChangeDuringLoading.length > 0,
  );
  // Specimens (numbered as in the list below) whose stress records break
  // BRO's definitions; the stress charts leave them out.
  const brokenSpecimens = tests.flatMap((test, index) =>
    followsStressDefinitions(test) ? [] : [index + 1],
  );
  const hasStressData = testsWithData.some((test) =>
    followsStressDefinitions(test),
  );
  // An unconsolidated undrained series gives the undrained shear strength,
  // not an effective-stress envelope.
  const unconsolidatedUndrained = tests.every(
    (test) =>
      test.determinationMethod.code === "belastenOngeconsolideerdOngedraineerd",
  );

  const hasRecordsWith = (
    field: "poreWaterPressureDifference" | "volumetricChange",
  ) =>
    testsWithData.some((test) =>
      test.loadStage.shearStressChangeDuringLoading.some(
        (record) => record[field] !== null,
      ),
    );
  // Undrained tests record Δu, drained tests the volumetric change.
  const hasPorePressureData = hasRecordsWith("poreWaterPressureDifference");
  const hasVolumetricChangeData = hasRecordsWith("volumetricChange");

  return (
    <div className="border border-gray-5 rounded-sm p-4">
      <h4 className="font-medium mbe-3">{t("triaxialTests")}</h4>
      <SeriesHeading specimens={specimens} />

      {brokenSpecimens.length > 0 && (
        <div className="mbe-4 p-3 bg-amber-50 border border-amber-200 rounded-sm text-sm text-amber-800">
          {t("triaxialStressDefinitionsBroken", {
            count: brokenSpecimens.length,
            specimens: brokenSpecimens.join(", "),
          })}
        </div>
      )}

      {testsWithData.length > 0 && (
        <>
          {/* Two charts side by side */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mbe-4">
            {/* Stress-strain chart */}
            {hasStressData && (
              <div>
                <h5 className="text-sm font-medium mbe-2 text-center">
                  {t("stressStrainCurves")}
                </h5>

                <PlotFigure
                  render={() =>
                    buildTriaxialStressStrainPlot(tests, t as TranslateFunction)
                  }
                  deps={[tests, t]}
                  filename={`${baseFilename}-stress-strain`}
                />
              </div>
            )}

            {/* Mohr circles chart */}
            {mohrCircles.length > 0 && (
              <div>
                <h5 className="text-sm font-medium mbe-2 text-center">
                  {t("mohrCircles")}
                </h5>

                <PlotFigure
                  render={() =>
                    buildTriaxialMohrCirclesPlot(
                      mohrCircles,
                      !unconsolidatedUndrained,
                      t as TranslateFunction,
                    )
                  }
                  deps={[mohrCircles, unconsolidatedUndrained, t]}
                  filename={`${baseFilename}-mohr`}
                />
              </div>
            )}

            {/* Excess pore pressure chart (undrained tests) */}
            {hasPorePressureData && (
              <div>
                <h5 className="text-sm font-medium mbe-2 text-center">
                  {t("excessPorePressure")}
                </h5>

                <PlotFigure
                  render={() =>
                    buildPorePressureStrainPlot(tests, t as TranslateFunction)
                  }
                  deps={[tests, t]}
                  filename={`${baseFilename}-pore-pressure`}
                />
              </div>
            )}

            {/* Volumetric change chart (drained tests) */}
            {hasVolumetricChangeData && (
              <div>
                <h5 className="text-sm font-medium mbe-2 text-center">
                  {t("volumetricChange")}
                </h5>

                <PlotFigure
                  render={() =>
                    buildVolumetricChangeStrainPlot(
                      tests,
                      t as TranslateFunction,
                    )
                  }
                  deps={[tests, t]}
                  filename={`${baseFilename}-volumetric-change`}
                />
              </div>
            )}

            {/* Effective stress paths, from the records' effective stresses */}
            {hasStressData && (
              <div>
                <h5 className="text-sm font-medium mbe-2 text-center">
                  {t("effectiveStressPaths")}
                </h5>

                <PlotFigure
                  render={() =>
                    buildStressPathPlot(tests, t as TranslateFunction)
                  }
                  deps={[tests, t]}
                  filename={`${baseFilename}-stress-path`}
                />
              </div>
            )}
          </div>

          {/* Legend: each specimen by its depth and consolidation stress */}
          <div className="flex flex-wrap gap-4 justify-center text-sm mbe-4">
            {testsWithData.map((test, index) => {
              const confiningStress =
                test.consolidationStageAtLoading?.horizontalConsolidationStress;
              const originalIndex = tests.indexOf(test);
              const specimen = specimens[originalIndex];
              return (
                <div key={index} className="flex items-center gap-2">
                  <div
                    aria-hidden="true"
                    className="w-4 h-0.5"
                    style={{
                      backgroundColor:
                        CHART_COLORS[originalIndex % CHART_COLORS.length],
                    }}
                  ></div>
                  <span>
                    {specimen && `${specimenDepth(specimen)}: `}σ′h,c ={" "}
                    {formatQuantity(
                      confiningStress,
                      CONSOLIDATION_UNITS.horizontalConsolidationStress,
                    ) ?? "?"}{" "}
                    ({formatCode(test.determinationMethod)})
                  </span>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Test details */}
      <div className="mbs-4 space-y-3">
        {tests.map((test, index) => {
          const circle = mohrCircles.find((c) => c.testIndex === index);
          // The undrained shear strength of a UU test is its peak shear stress
          const undrainedStrength =
            unconsolidatedUndrained && followsStressDefinitions(test)
              ? findPeak(test)?.shearStress
              : undefined;
          const saturation = test.saturationStageAtLoading;
          const consolidation = test.consolidationStageAtLoading;
          const specimen = test.madeSpecimenForLoading;
          return (
            <div key={index} className="p-3 bg-gray-2 rounded-sm text-sm">
              <div className="flex items-center gap-2 mbe-2">
                <div
                  aria-hidden="true"
                  className="size-3 rounded-full"
                  style={{
                    backgroundColor: CHART_COLORS[index % CHART_COLORS.length],
                  }}
                ></div>
                <span className="font-medium">
                  {t("labSpecimen")} {index + 1}
                  {specimens[index] &&
                    ` (${specimenDepth(specimens[index])})`}:{" "}
                  {formatCode(test.determinationMethod)}
                </span>
              </div>

              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
                <ConditionRows
                  rows={[
                    quantityRow(
                      t("specimenDiameter"),
                      test.beginDiameter,
                      UNITS.beginDiameter,
                    ),
                    quantityRow(
                      t("specimenHeight"),
                      test.beginHeight,
                      UNITS.beginHeight,
                    ),
                    circle && {
                      label: t("principalStressesAtPeak"),
                      // σ′₁ and σ′₃ follow from the records' effective vertical and shear stress
                      value: `${formatQuantity(circle.sigma3, RECORD_UNITS.verticalStress, 0)} / ${formatQuantity(circle.sigma1, RECORD_UNITS.verticalStress, 0)}`,
                    },
                    quantityRow(
                      `${t("undrainedShearStrength")} cu`,
                      undrainedStrength,
                      RECORD_UNITS.shearStress,
                      1,
                    ),
                    quantityRow(
                      t("waterContent"),
                      specimen?.waterContent,
                      SPECIMEN_UNITS.waterContent,
                      1,
                    ),
                    quantityRow(
                      t("bulkDensity"),
                      specimen?.volumetricMassDensity,
                      SPECIMEN_UNITS.volumetricMassDensity,
                      3,
                    ),
                    quantityRow(
                      t("dryBulkDensity"),
                      specimen?.dryVolumetricMassDensity,
                      SPECIMEN_UNITS.dryVolumetricMassDensity,
                      3,
                    ),
                    quantityRow(
                      t("backPressure"),
                      saturation?.backPressure,
                      SATURATION_UNITS.backPressure,
                    ),
                    quantityRow(
                      t("effectivePressure"),
                      saturation?.effectivePressure,
                      SATURATION_UNITS.effectivePressure,
                    ),
                    quantityRow(
                      t("skemptonBCoefficient"),
                      saturation?.skemptonB_Coefficient,
                      SATURATION_UNITS.skemptonB_Coefficient,
                      2,
                    ),
                    quantityRow(
                      t("verticalConsolidationStress"),
                      consolidation?.verticalConsolidationStress,
                      CONSOLIDATION_UNITS.verticalConsolidationStress,
                    ),
                    quantityRow(
                      t("horizontalConsolidationStress"),
                      consolidation?.horizontalConsolidationStress,
                      CONSOLIDATION_UNITS.horizontalConsolidationStress,
                    ),
                    quantityRow(
                      t("lateralEarthPressureCoefficient"),
                      consolidation?.lateralEarthPressureCoefficient,
                      CONSOLIDATION_UNITS.lateralEarthPressureCoefficient,
                      2,
                    ),
                    quantityRow(
                      t("strainAfterConsolidation"),
                      consolidation?.verticalStrain,
                      CONSOLIDATION_UNITS.verticalStrain,
                      2,
                    ),
                    {
                      label: t("dataPoints"),
                      value:
                        test.loadStage.shearStressChangeDuringLoading.length,
                    },
                  ]}
                />
              </dl>

              <TestConditions
                rows={[
                  booleanRow(t("filterPaperUsed"), test.filterPaperUsed, t),
                  booleanRow(
                    t("apparatusDeformationApplied"),
                    test.apparatusDeformationApplied,
                    t,
                  ),
                  booleanRow(t("specimenDisturbed"), test.specimenDisturbed, t),
                  booleanRow(t("specimenTrimmed"), test.specimenTrimmed, t),
                  booleanRow(t("topCapTiltable"), test.topCapTiltable, t),
                  booleanRow(
                    t("drainageStripsUsed"),
                    test.drainageStripsUsed,
                    t,
                  ),
                  booleanRow(
                    t("membraneSaturatedBefore"),
                    test.membraneSaturatedBefore,
                    t,
                  ),
                  booleanRow(
                    t("cellDeformationApplied"),
                    test.cellDeformationApplied,
                    t,
                  ),
                  quantityRow(
                    t("membraneThickness"),
                    test.membraneCorrection.thickness,
                    UNITS.membraneCorrection.thickness,
                  ),
                  booleanRow(t("porousDiscWet"), saturation?.porousDiscWet, t),
                  booleanRow(
                    t("porousDiscRough"),
                    saturation?.porousDiscRough,
                    t,
                  ),
                  booleanRow(
                    t("constantHeight"),
                    saturation?.constantHeight,
                    t,
                  ),
                  booleanRow(
                    t("disturbanceInduced"),
                    saturation?.disturbanceInduced,
                    t,
                  ),
                  booleanRow(
                    t("cellPressureAutomaticallyControlled"),
                    saturation?.cellPressureAutomaticallyControlled,
                    t,
                  ),
                  quantityRow(
                    t("stressDifference"),
                    saturation?.stressDifference,
                    SATURATION_UNITS.stressDifference,
                  ),
                  quantityRow(
                    t("strainAfterSaturation"),
                    saturation?.verticalStrain,
                    SATURATION_UNITS.verticalStrain,
                    2,
                  ),
                  booleanRow(
                    t("drainageTwoSided"),
                    consolidation?.drainageTwoSided,
                    t,
                  ),
                ]}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
