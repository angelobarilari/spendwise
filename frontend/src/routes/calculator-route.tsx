import { createRoute } from "@tanstack/react-router";
import { CalculatorPage } from "../features/calculators/calculator-page/CalculatorPage";
import { rootRoute } from "./root-route";
import { calculatorIdSchema } from "./schemas/calculator-route-params-schema";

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
