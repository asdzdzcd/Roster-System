import { AlertTriangle } from "lucide-react";
import { useDashboard } from "@/api/hooks";
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from "@/components/ui";
import { fmtMonth } from "@/lib/dates";
import { BrandsTab, EmployeesTab, HolidaysTab, PodsTab, ProcessesTab, RulesTab } from "./Tabs";

export default function Configuration({ month }: { month: string }) {
  const dash = useDashboard(month).data;
  return (
    <div className="space-y-3">
      <div><h1 className="text-xl font-semibold text-slate-900">Configuration</h1><p className="text-sm text-slate-500">People, brands, processes, pods, rules and holidays</p></div>
      {dash && dash.roster_status !== "NONE" && (
        <div className="flex items-start gap-2 rounded-md border border-orange-200 bg-orange-50 p-2.5 text-sm text-orange-800" role="note">
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
          A {dash.roster_status.toLowerCase()} roster exists for {fmtMonth(month)}. Changes to people, brands, processes, assignments, rules or holidays
          are validated against it immediately; regenerate it on Generate Roster to apply them fully.
        </div>
      )}
      <TabsRoot defaultValue="employees">
        <TabsList>
          {["employees", "brands", "processes", "pods", "rules", "holidays"].map((t) => (
            <TabsTrigger key={t} value={t}>{{ employees: "Employees", brands: "Brands", processes: "Processes", pods: "Pods", rules: "Coverage Rules", holidays: "Holidays" }[t]}</TabsTrigger>))}
        </TabsList>
        <TabsContent value="employees"><EmployeesTab /></TabsContent>
        <TabsContent value="brands"><BrandsTab /></TabsContent>
        <TabsContent value="processes"><ProcessesTab /></TabsContent>
        <TabsContent value="pods"><PodsTab /></TabsContent>
        <TabsContent value="rules"><RulesTab /></TabsContent>
        <TabsContent value="holidays"><HolidaysTab /></TabsContent>
      </TabsRoot>
    </div>
  );
}
