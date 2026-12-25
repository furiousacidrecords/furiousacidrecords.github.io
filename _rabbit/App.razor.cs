using System.Text.Json;
using Microsoft.JSInterop;

namespace Rabbit;

public partial class App
{
    Reagent[] stock = [], gear = [];
    Equation[] equations = [];
    int[] containers = [];
    Vessel[] bench = [new(), new(), new(), new()];
    int active, destination = 1;
    decimal ml = 10, amount = 1;
    string search = "", query = "", group = "", kind = "R", tab = "Bench";
    string message = "Loading stockroom…";
    bool ready;
    List<string> notes = [];
    const string Slot = "rabbit.lab.v1";
    readonly List<string> history = [];
    Vessel Current => bench[active];
    IEnumerable<Equation> Matches => equations.Where(e => e.Extent(Current) > 0);
    static string Label(int i) => $"Vessel {(char)('A'+i)}";
    static string Fmt(decimal n) => n.ToString("G7");
    decimal Capacity(Vessel v) => decimal.Parse(gear[v.Gear].Formula.Split(' ')[0]);
    bool Found(string s) => Reagent.Normalize(s).Contains(Reagent.Normalize(search.Trim()), StringComparison.OrdinalIgnoreCase);

    async Task<string[]> Rows(string file) => (await Http.GetStringAsync(file + ".txt"))
        .Split('\n', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);

    protected override async Task OnInitializedAsync()
    {
        try
        {
            stock = (await Rows("stock")).Select(Reagent.Parse).ToArray();
            gear = (await Rows("gear")).Select(Reagent.Parse).ToArray();
            equations = (await Rows("equations")).Select(Equation.Parse).ToArray();
            containers = Enumerable.Range(0, gear.Length).Where(i =>
                gear[i].Name is "Beaker" or "Volumetric flask").ToArray();
            if (new Uri(Nav.Uri).Query.Contains("scene=stockroom")) OpenStock();
            message = "Choose a vessel to begin.";
            ready = true;
        }
        catch { message = "Could not open the lab data. Reload this page to retry."; }
    }

    void OpenStock() => tab = "Stockroom";
    void ChangeGear(Microsoft.AspNetCore.Components.ChangeEventArgs e)
    {
        if (!int.TryParse(e.Value?.ToString(), out int id) || !containers.Contains(id)) return;
        if (Capacity(new Vessel { Gear=id }) < Current.Volume) { message="Choose a larger vessel."; return; }
        Change("Changed to " + gear[id].Name + " " + gear[id].Formula, () => Current.Gear=id);
    }
    void Dose(Reagent r)
    {
        if (amount < 0.000001m || amount > 100000 || r.Mass=="Variable")
        { message="Enter 0.000001 to 100000 mmol of a single compound."; return; }
        Change($"Added {amount} mmol {r.Name} ({r.Formula})", () => Current.Add(r.Key, amount));
        tab="Bench";
    }
    void Empty() => Change("Emptied", () => bench[active]=new Vessel { Gear=Current.Gear });
    void Dilute()
    {
        if (ml < 0.000001m || ml > Capacity(Current)-Current.Volume) { message="Check volume and capacity."; return; }
        Change($"Added {ml} mL solvent", () => Current.Volume+=ml);
    }
    void Transfer() => Change($"Transferred {ml} mL to {Label(destination)}",
        () => Current.Pour(bench[destination], ml, Capacity(bench[destination])));
    void React(Equation e) => Change(e.Text, () => e.Apply(Current));
    void Demo()
    {
        if (Current.Amounts.Count>0 || Current.Volume>0){message="Select an empty vessel first.";return;}
        Change("Example with 1 mmol each of HCl and NaOH in 50 mL", () => {
            Current.Volume=50; Current.Add("HCl",1); Current.Add("NaOH",1);
        });
    }
    public record Snapshot(Vessel[] Bench, int Active, List<string> Notes);
    string Pack() => JsonSerializer.Serialize(new Snapshot(bench,active,notes), LabJson.Default.Snapshot);
    void Remember(string state)
    {
        history.Add(state);
        if(history.Count>30) history.RemoveAt(0);
    }
    void Change(string action, Action apply)
    {
        var before=Pack();
        try { apply(); }
        catch(InvalidOperationException ex) { message=ex.Message; return; }
        Remember(before);
        message=Label(active)+" · "+action;
        notes.Add(message);
    }
    void Unpack(string json)
    {
        var s=JsonSerializer.Deserialize(json,LabJson.Default.Snapshot);
        if(s?.Bench?.Length!=4 || s.Active is <0 or >3 || s.Notes==null ||
           s.Bench.Any(v=>v==null || !containers.Contains(v.Gear) || v.Volume<0 ||
           v.Volume>Capacity(v) || v.Amounts==null || v.Amounts.Values.Any(n=>n<=0 || n>1e18m)))
           throw new FormatException();
        (bench,active,notes)=(s.Bench,s.Active,s.Notes);
    }
    void Undo()
    {
        if(history.Count==0)return;
        Unpack(history[^1]); history.RemoveAt(history.Count-1);
        message="Last change undone.";
    }
    async Task Save()
    {
        try { await JS.InvokeVoidAsync("localStorage.setItem",Slot,Pack()); message="Saved in this browser."; }
        catch(JSException) { message="Browser storage unavailable. Leave the lab open to keep your work."; }
    }
    async Task Restore()
    {
        try {
            var data=await JS.InvokeAsync<string?>("localStorage.getItem",Slot);
            if(data==null){message="No saved lab in this browser.";return;}
            var before=Pack(); Unpack(data); Remember(before); message="Saved lab restored.";
        }
        catch { message="Could not read the saved lab."; }
    }
}

[System.Text.Json.Serialization.JsonSerializable(typeof(App.Snapshot))]
internal partial class LabJson : System.Text.Json.Serialization.JsonSerializerContext { }
