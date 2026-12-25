namespace Rabbit;

public record Reagent(string Group, string Form, string Name, string Formula, string Mass)
{
    public string Key => Mass == "Variable" ? Name : Normalize(Formula.Split(' ')[0]);
    public static string Normalize(string s) => new(s.Replace("(aq)", "").Replace('·', '.')
        .Select(c => c is >= '₀' and <= '₉' ? (char)('0' + c - '₀') : c).ToArray());

    public static Reagent Parse(string row)
    {
        var f = row.Split('|');
        return new(f[0], f[1], f[2], f[3], f[4]);
    }
}

public record Equation(string Kind, string Family, string Text)
{
    public Dictionary<string, decimal> Inputs { get; } = Terms(Text.Split(" -> ")[0]);
    public Dictionary<string, decimal> Outputs { get; } = Terms(Text.Split(" -> ")[1]);
    public static Equation Parse(string row)
    {
        var f = row.Split('|');
        return new(f[0], f[1], f[2]);
    }
    static Dictionary<string, decimal> Terms(string side)
    {
        var terms = new Dictionary<string, decimal>();
        foreach (var term in side.Split(" + "))
        {
            var parts = term.Split(' ');
            terms.Add(parts[^1], parts.Length == 1 ? 1 : decimal.Parse(parts[0]));
        }
        return terms;
    }
    public decimal Extent(Vessel v) => Kind == "R"
        ? Inputs.Min(p => v.Amounts.GetValueOrDefault(p.Key) / p.Value) : 0;

    public void Apply(Vessel v)
    {
        var extent = Extent(v);
        if (extent <= 0) throw new InvalidOperationException("Missing reactants or reference-only equation.");
        foreach (var (key, n) in Inputs) v.Add(key, -extent * n);
        foreach (var (key, n) in Outputs) v.Add(key, extent * n);
    }
}

public class Vessel
{
    public int Gear { get; set; } = 2;
    public decimal Volume { get; set; }
    public Dictionary<string, decimal> Amounts { get; set; } = new();
    public void Add(string key, decimal amount)
    {
        var result = Amounts.GetValueOrDefault(key) + amount;
        if (result < -0.000000000001m) throw new InvalidOperationException("Insufficient material.");
        if (result <= 0.000000000001m) Amounts.Remove(key);
        else Amounts[key] = result;
    }
    public void Pour(Vessel target, decimal ml, decimal capacity)
    {
        if (target == this || ml <= 0 || ml > Volume || target.Volume + ml > capacity)
            throw new InvalidOperationException("Check transfer volume and destination capacity.");
        foreach (var (key, value) in Amounts.ToArray())
        {
            var portion = value * (ml / Volume);
            target.Add(key, portion);
            Add(key, -portion);
        }
        Volume -= ml;
        target.Volume += ml;
    }
}
