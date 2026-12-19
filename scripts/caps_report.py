#!/usr/bin/env python3
"""Parse GIBS WMTS capabilities and print candidate layer metadata."""
import xml.etree.ElementTree as ET
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
W = "{http://www.opengis.net/wmts/1.0}"
O = "{http://www.opengis.net/ows/1.1}"

want = {
    "MERRA2_2m_Air_Temperature_Monthly", "IMERG_Precipitation_Rate",
    "MODIS_Terra_L3_NDVI_Monthly", "VIIRS_NOAA20_CorrectedReflectance_TrueColor",
    "VIIRS_SNPP_CorrectedReflectance_TrueColor", "VIIRS_Black_Marble",
    "GPW_Population_Density_2020", "ASTER_GDEM_Color_Shaded_Relief",
    "AMSRU2_Sea_Ice_Concentration_12km", "GHRSST_L4_MUR_Sea_Surface_Temperature",
    "MODIS_Terra_L3_Land_Surface_Temp_Monthly_Day",
    "MERRA2_Precipitation_Bias_Corrected_Monthly",
    "MODIS_Terra_L3_Snow_Cover_Monthly_Average_Pct",
    "MODIS_Terra_L3_Snow_Extent_Monthly",
    "Landsat_Human_Built-up_And_Settlement_Extent",
    "MODIS_Terra_Aerosol_Optical_Depth_3km",
    "MODIS_Terra_Cloud_Fraction_Day", "MODIS_Terra_Cloud_Fraction_Night",
    "MODIS_Terra_Chlorophyll_A", "VIIRS_NOAA20_Chlorophyll_a",
    "MODIS_Combined_L3_IGBP_Land_Cover_Type_Annual",
    "MODIS_Terra_CorrectedReflectance_TrueColor",
    "MODIS_Terra_Thermal_Anomalies_All",
    "MODIS_Terra_Thermal_Anomalies_Day",
    "MODIS_Combined_Flood_1-Day", "VIIRS_Combined_Flood_1-Day",
    "MERRA2_Total_Precipitable_Water_Vapor_Monthly",
    "MERRA2_Surface_Albedo_Monthly",
    "MERRA2_Total_Aerosol_Optical_Thickness_550nm_Extinction_Monthly",
    "OMI_Nitrogen_Dioxide_Tropo_Column",
    "OCO2_L2_CO2_Concentration_Daily",
    "SMAP_L3_Sea_Surface_Salinity_CAP_Monthly",
    "MODIS_Terra_L3_Sea_Ice_Daily", "MODIS_Terra_NDVI_8Day",
    "MODIS_Terra_L3_NDVI_8Day", "MODIS_Terra_L3_Land_Surface_Temp_Monthly_Day",
    "SRTM_Color_Index", "MODIS_Terra_L3_Total_Cloud_Fraction_Monthly",
    "GPM_3IMERGDF_07", "MODIS_Combined_L4_FPAR_8Day",
    "VIIRS_NOAA20_Thermal_Anomalies_375m_All",
    "MODIS_Terra_L3_Soil_Moisture", "SPL3SMP_E_Soil_Moisture",
    "Aquarius_Sea_Surface_Salinity_Monthly",
    "AIRS_L3_Carbon_Dioxide_AIRS_AMSU_Monthly",
    "MODIS_Combined_Flood_2-Day", "VIIRS_Combined_Flood_2-Day",
    "MODIS_Terra_L3_Snow_Cover_Daily", "MODIS_Terra_L3_Snow_Albedo_Daily_Tile",
    "MODIS_Terra_L3_Albedo_Daily_Tile",
}

keywords = re.compile(
    r"(Salinity|Salt|Chlorophyll|Soil_Moisture|Aerosol|Built-up|Land_Cover|"
    r"Cloud_Fraction|CO2|Carbon_Dioxide|NDVI|NDSI|Precip|Snow|Thermal|"
    r"Sea_Ice|Sea_Surface|Population|Black_Marble|Shaded_Relief|TrueColor|"
    r"Air_Temperature|IMERG|Flood|Drought|Land_Surface_Temp|GPW|Night)"
)

root = ET.parse(ROOT / "gibs.xml").getroot()
rows = []
for layer in root.findall(f".//{W}Layer"):
    ident = (layer.findtext(f"{O}Identifier") or "").strip()
    if ident not in want and not keywords.search(ident):
        continue
    fmt = (layer.findtext(f"{W}Format") or "").strip()
    tms_list = []
    for link in layer.findall(f"{W}TileMatrixSetLink"):
        tms = (link.findtext(f"{W}TileMatrixSet") or "").strip()
        lim = link.find(f"{W}TileMatrixSetLimits")
        maxz = None
        if lim is not None:
            ids = []
            for e in lim.findall(f"{W}TileMatrixLimits"):
                tid = (e.findtext(f"{W}TileMatrix") or "").strip()
                if tid.isdigit():
                    ids.append(int(tid))
            if ids:
                maxz = max(ids)
        tms_list.append(f"{tms}@{maxz}")
    dims = []
    for d in layer.findall(f"{W}Dimension"):
        dname = (d.findtext(f"{O}Identifier") or "").strip()
        default = (d.findtext(f"{W}Default") or "").strip()
        vals = [(v.text or "").strip() for v in d.findall(f"{W}Value")]
        dims.append(f"{dname}:default={default};n={len(vals)};first={vals[0] if vals else ''};last={vals[-1] if vals else ''}")
    styles = [(s.findtext(f"{O}Identifier") or "").strip() for s in layer.findall(f"{W}Style")]
    rows.append(f"{ident} | fmt={fmt} | styles={styles} | tms={';'.join(tms_list)} | dims={' || '.join(dims)}")

with open(ROOT / "scripts" / "layers_caps.txt", "w", encoding="utf-8") as f:
    f.write("\n".join(sorted(set(rows))))
print(f"{len(set(rows))} layers written")
