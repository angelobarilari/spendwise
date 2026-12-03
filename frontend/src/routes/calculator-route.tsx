import { createRoute } from "@tanstack/react-router";
import { z } from "zod";
import { CalculatorPage } from "../features/calculators/calculator-page/CalculatorPage";
import { rootRoute } from "./root-route";

const calculatorIdSchema = z.enum(["daily-budget", "affordability", "runway", "payment-delay"]);

export const calculatorRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/tools/$toolId",
  parseParams: (params) => ({ toolId: calculatorIdSchema.parse(params.toolId) }),
  component: CalculatorRouteComponent,
});

function CalculatorRouteComponent() {
  const { toolId } = calculatorRoute.useParams();
  return <CalculatorPage toolId={toolId} />;
}
