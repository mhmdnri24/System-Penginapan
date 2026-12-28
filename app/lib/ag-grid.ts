import { ModuleRegistry, type Module } from "ag-grid-community";
import { AllCommunityModule } from "ag-grid-community";

let communityRegistered = false;
let enterpriseRegistered = false;

export function ensureAgGridCommunityRegistered(): void {
  if (communityRegistered) return;
  ModuleRegistry.registerModules([AllCommunityModule]);
  communityRegistered = true;
}

export async function ensureAgGridEnterpriseRegistered(licenseKey?: string): Promise<boolean> {
  ensureAgGridCommunityRegistered();
  if (enterpriseRegistered) return true;

  try {
    // Load dinamis agar build tetap jalan meski paket Enterprise tidak dipakai di environment tertentu
    const enterpriseMod = await import("ag-grid-enterprise");
    const enterpriseModules = (enterpriseMod.AllEnterpriseModule ?? []) as Module[];
    if (licenseKey && typeof enterpriseMod.LicenseManager?.setLicenseKey === "function") {
      enterpriseMod.LicenseManager.setLicenseKey(licenseKey);
    }
    if (Array.isArray(enterpriseModules) && enterpriseModules.length > 0) {
      ModuleRegistry.registerModules(enterpriseModules);
    } else if (enterpriseMod.AllEnterpriseModule) {
      ModuleRegistry.registerModules([enterpriseMod.AllEnterpriseModule as unknown as Module]);
    }
    enterpriseRegistered = true;
    return true;
  } catch {
    return false;
  }
}